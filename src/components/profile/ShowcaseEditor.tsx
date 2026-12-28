'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/src/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { BinderVisibility, CardCondition } from '@/prisma/generated/enums';
import { useBinderStore } from '@/src/lib/store/binderStore';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { ShowcaseSlotInput, useProfileStore } from '@/src/lib/store/profileStore';
import { useIsOffline } from '@/src/providers/OfflineProvider';
import { ResilientImage } from '@/src/components/cards/ResilientImage';
import r2ImageLoader from '@/src/lib/loader';
import { formatGradeBadge, getGradePillClassName } from '@/src/shared-types/grading';
import { VARIANT_SHORT_LABELS } from '@/src/shared-types/wishlist';
import { MAX_SHOWCASE_SLOTS } from '@/src/shared-types/profile';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    Globe,
    Lock,
    Plus,
    Search,
    Sparkles,
    X
} from 'lucide-react';
import { toast } from 'sonner';

const NONE_BINDER_VALUE = '__none__';

export interface ShowcaseEditorProps {
    /** Called after a featured binder or spotlight card update succeeds (e.g. to refresh RSC). */
    onChanged?: () => void;
    /** Optional initial slot index to open the collection picker for immediately. */
    initialPickerSlotIndex?: number | null;
}

export function ShowcaseEditor({
    onChanged,
    initialPickerSlotIndex = null
}: ShowcaseEditorProps = {}) {
    const isOffline = useIsOffline();
    const profile = useProfileStore((s) => s.profile);
    const showcaseCards = useProfileStore((s) => s.showcaseCards);
    const updateDisplay = useProfileStore((s) => s.updateDisplay);
    const setShowcaseSlots = useProfileStore((s) => s.setShowcaseSlots);

    const binders = useBinderStore((s) => s.binders);
    const collectionEntries = useCollectionStore((s) => s.entries);
    const cardMap = useCardStore((s) => s.cardMap);
    const names = useCardStore((s) => s.names);
    const sets = useCardStore((s) => s.sets);

    const [pickerSlotIndex, setPickerSlotIndex] = useState<number | null>(initialPickerSlotIndex);
    const [pickerSearch, setPickerSearch] = useState('');
    const [gradedOnly, setGradedOnly] = useState(false);

    const collectionById = useMemo(
        () => new Map(collectionEntries.map((entry) => [entry.id, entry])),
        [collectionEntries]
    );

    const selectedBinderId = profile?.showcaseBinderId ?? NONE_BINDER_VALUE;
    const selectedBinder = useMemo(
        () =>
            selectedBinderId !== NONE_BINDER_VALUE
                ? (binders.find((b) => b.id === selectedBinderId) ?? null)
                : null,
        [binders, selectedBinderId]
    );

    const slotAssignments = useMemo(() => {
        const bySlot = new Map<number, string>();
        for (const item of showcaseCards) {
            if (collectionById.has(item.collectionEntryId)) {
                bySlot.set(item.slotIndex, item.collectionEntryId);
            }
        }
        return bySlot;
    }, [showcaseCards, collectionById]);

    const pinnedEntryIds = useMemo(
        () => new Set(Array.from(slotAssignments.values())),
        [slotAssignments]
    );

    const resolveCollectionMeta = (entryId: string) => {
        const entry = collectionById.get(entryId);
        if (!entry) return null;
        const idx = cardMap.get(entry.cardId);
        const setMeta = idx ? sets[idx.s] : null;
        return {
            entry,
            cardName: (idx ? names[idx.n] : undefined) ?? entry.cardId,
            setName: setMeta?.name ?? 'Unknown Set',
            imageKey: idx?.img ?? `cards/${entry.cardId}`
        };
    };

    const pickerEntries = useMemo(() => {
        const query = pickerSearch.trim().toLowerCase();
        return collectionEntries.filter((entry) => {
            if (gradedOnly && entry.condition !== CardCondition.graded) {
                return false;
            }
            if (!query) return true;
            const idx = cardMap.get(entry.cardId);
            const setMeta = idx ? sets[idx.s] : null;
            const name = ((idx ? names[idx.n] : '') ?? '').toLowerCase();
            const setName = (setMeta?.name ?? '').toLowerCase();
            const number = (idx?.num ?? '').toLowerCase();
            return name.includes(query) || setName.includes(query) || number.includes(query);
        });
    }, [collectionEntries, gradedOnly, pickerSearch, cardMap, names, sets]);

    const persistSlots = async (nextMap: Map<number, string>, successMessage: string) => {
        const payload: ShowcaseSlotInput[] = [];
        for (let i = 0; i < MAX_SHOWCASE_SLOTS; i += 1) {
            const entryId = nextMap.get(i);
            if (entryId) {
                payload.push({ slotIndex: i, collectionEntryId: entryId });
            }
        }
        const ok = await setShowcaseSlots(payload);
        if (ok) {
            toast.success(
                isOffline
                    ? `${successMessage} (saved locally — reconnect to sync)`
                    : successMessage
            );
            onChanged?.();
        }
    };

    const handleBinderChange = async (value: string) => {
        const nextId = value === NONE_BINDER_VALUE ? null : value;
        const ok = await updateDisplay({ showcaseBinderId: nextId });
        if (ok) {
            const base = nextId ? 'Featured binder updated' : 'Featured binder cleared';
            toast.success(isOffline ? `${base} (saved locally — reconnect to sync)` : base);
            onChanged?.();
        }
    };

    const handlePickCard = async (entryId: string) => {
        if (pickerSlotIndex === null) return;
        const nextMap = new Map(slotAssignments);
        nextMap.set(pickerSlotIndex, entryId);
        setPickerSlotIndex(null);
        setPickerSearch('');
        await persistSlots(nextMap, 'Spotlight card updated');
    };

    const handleRemoveSlot = async (slotIndex: number) => {
        const nextMap = new Map(slotAssignments);
        nextMap.delete(slotIndex);
        await persistSlots(nextMap, 'Spotlight slot cleared');
    };

    const handleSwapSlots = async (a: number, b: number) => {
        if (b < 0 || b >= MAX_SHOWCASE_SLOTS) return;
        const nextMap = new Map(slotAssignments);
        const valA = nextMap.get(a);
        const valB = nextMap.get(b);
        if (valB) nextMap.set(a, valB);
        else nextMap.delete(a);
        if (valA) nextMap.set(b, valA);
        else nextMap.delete(b);
        await persistSlots(nextMap, 'Showcase order updated');
    };

    return (
        <div className='space-y-6'>
            {/* Featured Binder picker */}
            <div className='space-y-2'>
                <Label htmlFor='featured-binder-select'>Featured binder</Label>
                <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
                    <Select value={selectedBinderId} onValueChange={(v) => void handleBinderChange(v)}>
                        <SelectTrigger id='featured-binder-select' className='sm:max-w-sm'>
                            <SelectValue placeholder='Choose a featured binder' />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NONE_BINDER_VALUE}>None</SelectItem>
                            {binders.map((binder) => (
                                <SelectItem key={binder.id} value={binder.id}>
                                    <span className='flex items-center gap-2'>
                                        {binder.visibility === BinderVisibility.PUBLIC ? (
                                            <Globe className='h-3.5 w-3.5 text-emerald-500' />
                                        ) : (
                                            <Lock className='h-3.5 w-3.5 text-muted-foreground' />
                                        )}
                                        <span>{binder.name}</span>
                                        <span className='text-[11px] text-muted-foreground'>
                                            ({binder.cols}×{binder.rows})
                                        </span>
                                    </span>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {selectedBinder && (
                        <Link
                            href={`/dashboard/binders/${encodeURIComponent(selectedBinder.id)}`}
                            className='text-xs font-medium text-primary hover:underline'
                        >
                            Open binder
                        </Link>
                    )}
                </div>

                {selectedBinder?.visibility === BinderVisibility.PRIVATE && (
                    <p className='flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400'>
                        <AlertTriangle className='h-3.5 w-3.5 shrink-0' />
                        <span>
                            This binder is currently Private — visitors won&apos;t see it on your
                            profile until you make it Public.
                        </span>
                    </p>
                )}

                {binders.length === 0 && (
                    <p className='text-xs text-muted-foreground'>
                        Create a binder in{' '}
                        <Link href='/dashboard/binders' className='text-primary hover:underline'>
                            Binders
                        </Link>{' '}
                        to feature it at the top of your profile.
                    </p>
                )}
            </div>

            {/* 4 Owned Spotlight Cards */}
            <div className='space-y-2'>
                <div className='flex items-center justify-between gap-2'>
                    <div className='flex items-center gap-1.5'>
                        <Sparkles className='h-4 w-4 text-primary' aria-hidden='true' />
                        <span className='text-sm font-medium'>Spotlight cards (up to 4)</span>
                    </div>
                    <span className='text-xs tabular-nums text-muted-foreground'>
                        {slotAssignments.size} / {MAX_SHOWCASE_SLOTS} pinned
                    </span>
                </div>

                <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                    {Array.from({ length: MAX_SHOWCASE_SLOTS }).map((_, slotIndex) => {
                        const entryId = slotAssignments.get(slotIndex);
                        const meta = entryId ? resolveCollectionMeta(entryId) : null;

                        if (!meta) {
                            return (
                                <button
                                    key={slotIndex}
                                    type='button'
                                    onClick={() => {
                                        setPickerSlotIndex(slotIndex);
                                        setPickerSearch('');
                                        setGradedOnly(false);
                                    }}
                                    className='flex aspect-[2.5/3.5] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-3 text-center text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                >
                                    <Plus className='h-5 w-5' />
                                    <span className='text-xs font-medium'>
                                        Slot {slotIndex + 1}
                                    </span>
                                    <span className='text-[11px]'>Pin card</span>
                                </button>
                            );
                        }

                        const { entry, cardName, setName, imageKey } = meta;
                        const isGraded =
                            entry.condition === CardCondition.graded &&
                            entry.gradingCompany &&
                            entry.grade;

                        return (
                            <div
                                key={slotIndex}
                                className='group flex flex-col overflow-hidden rounded-lg border border-border bg-card'
                            >
                                <button
                                    type='button'
                                    onClick={() => {
                                        setPickerSlotIndex(slotIndex);
                                        setPickerSearch('');
                                        setGradedOnly(false);
                                    }}
                                    className='relative aspect-[2.5/3.5] w-full overflow-hidden bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                                    aria-label={`Replace slot ${slotIndex + 1}: ${cardName}`}
                                >
                                    <ResilientImage
                                        loader={r2ImageLoader}
                                        src={imageKey}
                                        alt={cardName}
                                        fill
                                        sizes='200px'
                                        className='object-cover'
                                    />
                                    <span className='absolute left-1.5 top-1.5 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold text-foreground backdrop-blur-sm'>
                                        #{slotIndex + 1}
                                    </span>
                                    {isGraded && (
                                        <span
                                            className={`absolute bottom-1.5 left-1.5 rounded border px-1.5 py-0.5 text-[10px] font-bold ${getGradePillClassName(entry.gradingCompany!, entry.grade!)}`}
                                        >
                                            {formatGradeBadge(entry.gradingCompany!, entry.grade!)}
                                        </span>
                                    )}
                                </button>

                                <div className='flex flex-1 flex-col gap-1.5 p-2'>
                                    <div className='min-w-0'>
                                        <p className='truncate text-xs font-semibold text-foreground'>
                                            {cardName}
                                        </p>
                                        <p className='truncate text-[10px] text-muted-foreground'>
                                            {setName} · {VARIANT_SHORT_LABELS[entry.variant]}
                                        </p>
                                    </div>

                                    <div className='mt-auto flex items-center justify-between gap-1 pt-1'>
                                        <div className='flex items-center gap-0.5'>
                                            <Button
                                                type='button'
                                                variant='ghost'
                                                size='icon'
                                                disabled={slotIndex === 0}
                                                onClick={() =>
                                                    void handleSwapSlots(slotIndex, slotIndex - 1)
                                                }
                                                aria-label={`Move slot ${slotIndex + 1} left`}
                                                className='h-6 w-6 text-muted-foreground'
                                            >
                                                <ArrowLeft className='h-3 w-3' />
                                            </Button>
                                            <Button
                                                type='button'
                                                variant='ghost'
                                                size='icon'
                                                disabled={slotIndex === MAX_SHOWCASE_SLOTS - 1}
                                                onClick={() =>
                                                    void handleSwapSlots(slotIndex, slotIndex + 1)
                                                }
                                                aria-label={`Move slot ${slotIndex + 1} right`}
                                                className='h-6 w-6 text-muted-foreground'
                                            >
                                                <ArrowRight className='h-3 w-3' />
                                            </Button>
                                        </div>
                                        <Button
                                            type='button'
                                            variant='ghost'
                                            size='icon'
                                            onClick={() => void handleRemoveSlot(slotIndex)}
                                            aria-label={`Unpin slot ${slotIndex + 1}`}
                                            className='h-6 w-6 text-muted-foreground hover:text-destructive'
                                        >
                                            <X className='h-3.5 w-3.5' />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Collection Copy Picker Modal */}
            <Dialog
                open={pickerSlotIndex !== null}
                onOpenChange={(open) => !open && setPickerSlotIndex(null)}
            >
                <DialogContent className='max-h-[85vh] overflow-hidden sm:max-w-2xl'>
                    <DialogHeader>
                        <DialogTitle>
                            Pick spotlight card
                            {pickerSlotIndex !== null ? ` (Slot ${pickerSlotIndex + 1})` : ''}
                        </DialogTitle>
                        <DialogDescription>
                            Choose an owned card copy from your collection to pin to your profile
                            showcase.
                        </DialogDescription>
                    </DialogHeader>

                    <div className='flex flex-wrap items-center gap-2'>
                        <div className='relative flex-1'>
                            <Search className='pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
                            <Input
                                value={pickerSearch}
                                onChange={(e) => setPickerSearch(e.target.value)}
                                placeholder='Filter your collection by card, set, or #…'
                                className='pl-9'
                                autoFocus
                            />
                        </div>
                        <Button
                            type='button'
                            variant={gradedOnly ? 'default' : 'outline'}
                            size='sm'
                            onClick={() => setGradedOnly((prev) => !prev)}
                        >
                            Graded only
                        </Button>
                    </div>

                    <div className='max-h-[50vh] overflow-y-auto pr-1'>
                        {collectionEntries.length === 0 ? (
                            <p className='py-8 text-center text-sm text-muted-foreground'>
                                Your collection is empty. Add cards first to pin them to your
                                showcase.
                            </p>
                        ) : pickerEntries.length === 0 ? (
                            <p className='py-8 text-center text-sm text-muted-foreground'>
                                No matching owned cards.
                            </p>
                        ) : (
                            <div className='grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4'>
                                {pickerEntries.slice(0, 120).map((entry) => {
                                    const idx = cardMap.get(entry.cardId);
                                    const setMeta = idx ? sets[idx.s] : null;
                                    const cardName = (idx ? names[idx.n] : undefined) ?? entry.cardId;
                                    const setName = setMeta?.name ?? 'Unknown Set';
                                    const imageKey = idx?.img ?? `cards/${entry.cardId}`;
                                    const isCurrentSlot =
                                        pickerSlotIndex !== null &&
                                        slotAssignments.get(pickerSlotIndex) === entry.id;
                                    const isPinnedElsewhere =
                                        pinnedEntryIds.has(entry.id) && !isCurrentSlot;
                                    const isGraded =
                                        entry.condition === CardCondition.graded &&
                                        entry.gradingCompany &&
                                        entry.grade;

                                    return (
                                        <button
                                            key={entry.id}
                                            type='button'
                                            disabled={isPinnedElsewhere}
                                            onClick={() => void handlePickCard(entry.id)}
                                            className={`flex flex-col overflow-hidden rounded-lg border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                                isCurrentSlot
                                                    ? 'border-primary bg-primary/5'
                                                    : isPinnedElsewhere
                                                      ? 'cursor-not-allowed border-border opacity-50'
                                                      : 'border-border bg-card hover:border-primary'
                                            }`}
                                        >
                                            <div className='relative aspect-[2.5/3.5] w-full overflow-hidden rounded bg-muted'>
                                                <ResilientImage
                                                    loader={r2ImageLoader}
                                                    src={imageKey}
                                                    alt={cardName}
                                                    fill
                                                    sizes='140px'
                                                    className='object-cover'
                                                />
                                                {isGraded && (
                                                    <span
                                                        className={`absolute bottom-1 left-1 rounded border px-1 py-0.5 text-[9px] font-bold ${getGradePillClassName(entry.gradingCompany!, entry.grade!)}`}
                                                    >
                                                        {formatGradeBadge(
                                                            entry.gradingCompany!,
                                                            entry.grade!
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                            <p className='mt-1.5 truncate text-xs font-medium text-foreground'>
                                                {cardName}
                                            </p>
                                            <p className='truncate text-[10px] text-muted-foreground'>
                                                {setName} · {VARIANT_SHORT_LABELS[entry.variant]}
                                            </p>
                                            {isPinnedElsewhere && (
                                                <span className='mt-0.5 text-[10px] font-medium text-muted-foreground'>
                                                    Already pinned
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
