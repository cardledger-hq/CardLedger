'use client';

import { useState, useMemo, useCallback } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Badge } from '@/src/components/ui/badge';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import {
    CardCondition,
    CardVariant,
    GradingCompany,
    WishlistIntent
} from '@/prisma/generated/enums';
import { FrontendWishlistItem, useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import {
    CURRENCIES,
    useConvertToUsd,
    useCurrencyStore,
    useFormatPrice
} from '@/src/lib/store/currencyStore';
import { GRADER_SCALES, GRADING_COMPANIES } from '@/src/shared-types/grading';
import {
    buildAcquireDefaultsFromWishlistItem,
    formatWishlistSpecLabel,
    getAvailableCardVariants,
    VARIANT_DISPLAY_LABELS,
    WISHLIST_INTENT_LABELS,
    WISHLIST_INTENT_SHORT_LABELS
} from '@/src/shared-types/wishlist';
import { AddToCollectionModal } from '@/src/components/portfolio/AddToCollectionModal';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';
import { toast } from 'sonner';
import { Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';

const ANY_VALUE = '__ANY__';

const INTENT_OPTIONS: readonly WishlistIntent[] = [
    WishlistIntent.NONE,
    WishlistIntent.WANT_TO_BUY,
    WishlistIntent.WANT_TO_TRADE,
    WishlistIntent.WTB_OR_WTT
];

export interface WishlistItemModalProps {
    isOpen: boolean;
    onClose: () => void;
    cardId: string;
    cardName: string;
    /** 'add' opens create form directly; 'edit' edits `editingItem`; 'manage' lists all entries for this card */
    mode?: 'add' | 'edit' | 'manage';
    editingItem?: FrontendWishlistItem | null;
    initialIntent?: WishlistIntent;
}

export function WishlistItemModal(props: WishlistItemModalProps) {
    if (!props.isOpen) return null;

    const modalKey = [
        props.cardId,
        props.mode ?? 'add',
        props.editingItem?.id ?? '',
        props.initialIntent ?? WishlistIntent.NONE
    ].join('|');

    return <WishlistItemModalContent key={modalKey} {...props} />;
}

function WishlistItemModalContent({
    isOpen,
    onClose,
    cardId,
    cardName,
    mode = 'add',
    editingItem = null,
    initialIntent = WishlistIntent.NONE
}: WishlistItemModalProps) {
    const allWishlistItems = useWishlistStore((s) => s.items);
    const addItem = useWishlistStore((s) => s.addItem);
    const updateItem = useWishlistStore((s) => s.updateItem);
    const removeItem = useWishlistStore((s) => s.removeItem);

    const localCard = useCardStore((s) => s.cardMap.get(cardId));
    const cardPrices = useMarketStore((s) => s.prices[cardId]);
    const currency = useCurrencyStore((s) => s.currency);
    const formatPrice = useFormatPrice();
    const convertToUsd = useConvertToUsd();

    const cardEntries = useMemo(
        () => allWishlistItems.filter((i) => i.cardId === cardId),
        [allWishlistItems, cardId]
    );

    const availableVariants = useMemo(() => getAvailableCardVariants(localCard), [localCard]);

    const toLocalInputString = useCallback(
        (usdAmount: number | null | undefined): string => {
            if (usdAmount === null || usdAmount === undefined || !Number.isFinite(usdAmount)) {
                return '';
            }
            const rate = useCurrencyStore.getState().rates[currency] ?? 1;
            const decimals = new Intl.NumberFormat(CURRENCIES[currency].locale, {
                style: 'currency',
                currency
            }).resolvedOptions().maximumFractionDigits;
            return (usdAmount * rate).toFixed(decimals);
        },
        [currency]
    );

    const initialSeedItem = mode === 'edit' ? editingItem : null;

    const [activeView, setActiveView] = useState<'manage' | 'add' | 'edit'>(mode);
    const [activeEditItem, setActiveEditItem] = useState<FrontendWishlistItem | null>(editingItem);
    const [acquireItem, setAcquireItem] = useState<FrontendWishlistItem | null>(null);

    const [intent, setIntent] = useState<WishlistIntent>(
        initialSeedItem ? initialSeedItem.intent : initialIntent
    );
    const [desiredVariant, setDesiredVariant] = useState<CardVariant | null>(
        initialSeedItem ? initialSeedItem.desiredVariant : null
    );
    const [desiredCondition, setDesiredCondition] = useState<CardCondition | null>(
        initialSeedItem ? initialSeedItem.desiredCondition : null
    );
    const [desiredGradingCompany, setDesiredGradingCompany] = useState<GradingCompany | null>(
        initialSeedItem ? initialSeedItem.desiredGradingCompany : null
    );
    const [desiredGrade, setDesiredGrade] = useState<string | null>(
        initialSeedItem ? initialSeedItem.desiredGrade : null
    );
    const [targetPriceInput, setTargetPriceInput] = useState<string>(() =>
        initialSeedItem ? toLocalInputString(initialSeedItem.targetPrice) : ''
    );
    const [note, setNote] = useState<string>(initialSeedItem?.note ?? '');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const seedFormFromItem = useCallback(
        (item: FrontendWishlistItem | null, fallbackIntent: WishlistIntent) => {
            if (item) {
                setIntent(item.intent);
                setDesiredVariant(item.desiredVariant);
                setDesiredCondition(item.desiredCondition);
                setDesiredGradingCompany(item.desiredGradingCompany);
                setDesiredGrade(item.desiredGrade);
                setTargetPriceInput(toLocalInputString(item.targetPrice));
                setNote(item.note ?? '');
            } else {
                setIntent(fallbackIntent);
                setDesiredVariant(null);
                setDesiredCondition(null);
                setDesiredGradingCompany(null);
                setDesiredGrade(null);
                setTargetPriceInput('');
                setNote('');
            }
        },
        [toLocalInputString]
    );

    const handleConditionChange = (next: CardCondition | null) => {
        setDesiredCondition(next);
        if (next !== CardCondition.graded) {
            setDesiredGradingCompany(null);
            setDesiredGrade(null);
        }
    };

    const handleCompanyChange = (next: GradingCompany | null) => {
        setDesiredGradingCompany(next);
        if (!next) {
            setDesiredGrade(null);
        } else if (
            desiredGrade &&
            !GRADER_SCALES[next].some((opt) => opt.code === desiredGrade)
        ) {
            setDesiredGrade(null);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        let targetUsd: number | null = null;
        const trimmedTarget = targetPriceInput.trim();
        if (trimmedTarget) {
            const parsed = Number(trimmedTarget);
            if (!Number.isFinite(parsed) || parsed < 0) {
                toast.error('Enter a valid non-negative target price.');
                return;
            }
            targetUsd = currency === 'USD' ? parsed : convertToUsd(parsed, currency);
        }

        setIsSubmitting(true);
        try {
            if (activeView === 'edit' && activeEditItem) {
                await updateItem(activeEditItem.id, {
                    desiredVariant,
                    desiredCondition,
                    desiredGradingCompany:
                        desiredCondition === CardCondition.graded ? desiredGradingCompany : null,
                    desiredGrade:
                        desiredCondition === CardCondition.graded && desiredGradingCompany
                            ? desiredGrade
                            : null,
                    intent,
                    targetPrice: targetUsd,
                    note: note.trim() || null
                });
                toast.success('Wishlist entry updated');
                if (mode === 'manage') {
                    setActiveView('manage');
                    setActiveEditItem(null);
                } else {
                    onClose();
                }
            } else {
                const created = await addItem({
                    cardId,
                    desiredVariant,
                    desiredCondition,
                    desiredGradingCompany:
                        desiredCondition === CardCondition.graded ? desiredGradingCompany : null,
                    desiredGrade:
                        desiredCondition === CardCondition.graded && desiredGradingCompany
                            ? desiredGrade
                            : null,
                    intent,
                    targetPrice: targetUsd,
                    note: note.trim() || null
                });
                if (created) {
                    toast.success('Added to wishlist');
                    if (mode === 'manage') {
                        setActiveView('manage');
                    } else {
                        onClose();
                    }
                }
            }
        } catch {
            // Store rolls back and displays error toast
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRemove = async (itemId: string) => {
        try {
            await removeItem(itemId);
            toast.success('Removed from wishlist');
        } catch {
            // Store rolls back and displays error toast
        }
    };

    const acquireDefaults = useMemo(() => {
        if (!acquireItem) return null;
        return buildAcquireDefaultsFromWishlistItem(acquireItem, localCard, cardPrices);
    }, [acquireItem, localCard, cardPrices]);

    const currencySymbol = CURRENCIES[currency].symbol;

    return (
        <>
            <Dialog open={isOpen && !acquireItem} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-md'>
                    <DialogHeader>
                        <DialogTitle>
                            {activeView === 'manage'
                                ? `Wishlist — ${cardName}`
                                : activeView === 'edit'
                                  ? `Edit wishlist entry — ${cardName}`
                                  : `Add ${cardName} to wishlist`}
                        </DialogTitle>
                        <DialogDescription>
                            {activeView === 'manage'
                                ? 'Manage your saved variants, WTB/WTT intents, and target prices for this card.'
                                : 'Optionally pin a variant, condition/grade, WTB/WTT intent, and target price.'}
                        </DialogDescription>
                    </DialogHeader>

                    {activeView === 'manage' ? (
                        <div className='space-y-3'>
                            {cardEntries.length === 0 ? (
                                <p className='rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground'>
                                    No wishlist entries for this card yet.
                                </p>
                            ) : (
                                <div className='space-y-2'>
                                    {cardEntries.map((item) => (
                                        <div
                                            key={item.id}
                                            className='flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3'
                                        >
                                            <div className='flex items-start justify-between gap-2'>
                                                <div className='flex items-start gap-2.5'>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <button
                                                                type='button'
                                                                aria-label='Mark acquired'
                                                                onClick={() => setAcquireItem(item)}
                                                                className='group mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-muted-foreground/50 bg-background transition-colors hover:border-emerald-500 hover:bg-emerald-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                                            >
                                                                <Check className='h-3 w-3 text-emerald-600 opacity-0 transition-opacity group-hover:opacity-100 dark:text-emerald-400' />
                                                            </button>
                                                        </TooltipTrigger>
                                                        <TooltipContent
                                                            side='top'
                                                            className='px-2 py-1 text-xs'
                                                        >
                                                            Got it! Move to collection
                                                        </TooltipContent>
                                                    </Tooltip>

                                                    <div className='flex flex-wrap items-center gap-1.5'>
                                                        {item.intent !== WishlistIntent.NONE && (
                                                            <Badge
                                                                variant='secondary'
                                                                className='text-xs'
                                                            >
                                                                {
                                                                    WISHLIST_INTENT_SHORT_LABELS[
                                                                        item.intent
                                                                    ]
                                                                }
                                                            </Badge>
                                                        )}
                                                        <span className='text-sm font-medium'>
                                                            {formatWishlistSpecLabel(item)}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className='flex items-center gap-1'>
                                                    <Button
                                                        type='button'
                                                        variant='ghost'
                                                        size='icon'
                                                        className='h-7 w-7'
                                                        aria-label='Edit wishlist entry'
                                                        onClick={() => {
                                                            setActiveEditItem(item);
                                                            seedFormFromItem(item, item.intent);
                                                            setActiveView('edit');
                                                        }}
                                                    >
                                                        <Pencil className='h-3.5 w-3.5' />
                                                    </Button>
                                                    <Button
                                                        type='button'
                                                        variant='ghost'
                                                        size='icon'
                                                        className='h-7 w-7 text-destructive hover:text-destructive'
                                                        aria-label='Remove wishlist entry'
                                                        onClick={() => void handleRemove(item.id)}
                                                    >
                                                        <Trash2 className='h-3.5 w-3.5' />
                                                    </Button>
                                                </div>
                                            </div>

                                            {(item.targetPrice !== null || item.note) && (
                                                <div className='flex flex-wrap items-center gap-x-3 gap-y-1 pl-[26px] text-xs text-muted-foreground'>
                                                    {item.targetPrice !== null && (
                                                        <span className='tabular-nums'>
                                                            Target:{' '}
                                                            <strong className='text-foreground'>
                                                                {formatPrice(item.targetPrice)}
                                                            </strong>
                                                        </span>
                                                    )}
                                                    {item.note && (
                                                        <span className='truncate'>
                                                            {item.note}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            <DialogFooter className='flex-row justify-between sm:justify-between'>
                                <Button
                                    type='button'
                                    variant='outline'
                                    size='sm'
                                    onClick={() => {
                                        setActiveEditItem(null);
                                        seedFormFromItem(null, WishlistIntent.NONE);
                                        setActiveView('add');
                                    }}
                                >
                                    <Plus className='mr-1.5 h-3.5 w-3.5' />
                                    Add another entry
                                </Button>
                                <Button type='button' variant='ghost' size='sm' onClick={onClose}>
                                    Done
                                </Button>
                            </DialogFooter>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className='space-y-4'>
                            {/* Intent selector */}
                            <div className='space-y-1.5'>
                                <Label>Intent</Label>
                                <div className='grid grid-cols-2 gap-1.5 sm:grid-cols-4'>
                                    {INTENT_OPTIONS.map((opt) => (
                                        <button
                                            key={opt}
                                            type='button'
                                            onClick={() => setIntent(opt)}
                                            className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                                                intent === opt
                                                    ? 'border-primary bg-primary text-primary-foreground'
                                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {WISHLIST_INTENT_LABELS[opt]}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Optional Variant & Condition */}
                            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                                <div className='space-y-1.5'>
                                    <Label htmlFor='wish-variant'>Desired variant</Label>
                                    <Select
                                        value={desiredVariant ?? ANY_VALUE}
                                        onValueChange={(v) =>
                                            setDesiredVariant(
                                                v === ANY_VALUE ? null : (v as CardVariant)
                                            )
                                        }
                                    >
                                        <SelectTrigger id='wish-variant'>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value={ANY_VALUE}>Any variant</SelectItem>
                                            {availableVariants.map((v) => (
                                                <SelectItem key={v} value={v}>
                                                    {VARIANT_DISPLAY_LABELS[v]}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className='space-y-1.5'>
                                    <Label htmlFor='wish-condition'>Desired condition</Label>
                                    <Select
                                        value={desiredCondition ?? ANY_VALUE}
                                        onValueChange={(v) =>
                                            handleConditionChange(
                                                v === ANY_VALUE ? null : (v as CardCondition)
                                            )
                                        }
                                    >
                                        <SelectTrigger id='wish-condition'>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value={ANY_VALUE}>Any condition</SelectItem>
                                            <SelectItem value={CardCondition.nearMint}>
                                                Raw (Near Mint)
                                            </SelectItem>
                                            <SelectItem value={CardCondition.graded}>
                                                Graded slab
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Optional Graded specifics */}
                            {desiredCondition === CardCondition.graded && (
                                <div className='grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3'>
                                    <div className='space-y-1.5'>
                                        <Label htmlFor='wish-grader'>Grader (optional)</Label>
                                        <Select
                                            value={desiredGradingCompany ?? ANY_VALUE}
                                            onValueChange={(v) =>
                                                handleCompanyChange(
                                                    v === ANY_VALUE ? null : (v as GradingCompany)
                                                )
                                            }
                                        >
                                            <SelectTrigger id='wish-grader'>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value={ANY_VALUE}>
                                                    Any grader
                                                </SelectItem>
                                                {GRADING_COMPANIES.map((company) => (
                                                    <SelectItem key={company} value={company}>
                                                        {company}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className='space-y-1.5'>
                                        <Label htmlFor='wish-grade'>Grade (optional)</Label>
                                        <Select
                                            disabled={!desiredGradingCompany}
                                            value={desiredGrade ?? ANY_VALUE}
                                            onValueChange={(v) =>
                                                setDesiredGrade(v === ANY_VALUE ? null : v)
                                            }
                                        >
                                            <SelectTrigger id='wish-grade'>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value={ANY_VALUE}>Any grade</SelectItem>
                                                {desiredGradingCompany &&
                                                    GRADER_SCALES[desiredGradingCompany].map(
                                                        (opt) => (
                                                            <SelectItem
                                                                key={opt.code}
                                                                value={opt.code}
                                                            >
                                                                {opt.label}
                                                            </SelectItem>
                                                        )
                                                    )}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            )}

                            {/* Optional Target Price & Note */}
                            <div className='space-y-1.5'>
                                <Label htmlFor='wish-target-price'>
                                    Target price ({currency}, optional)
                                </Label>
                                <div className='relative'>
                                    <span className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground'>
                                        {currencySymbol}
                                    </span>
                                    <Input
                                        id='wish-target-price'
                                        type='number'
                                        min='0'
                                        step='any'
                                        value={targetPriceInput}
                                        onChange={(e) => setTargetPriceInput(e.target.value)}
                                        placeholder='Highlight when market drops to or below this'
                                        className='pl-6 tabular-nums'
                                    />
                                </div>
                                {desiredCondition === CardCondition.graded && (
                                    <p className='text-xs text-muted-foreground'>
                                        Target prices for graded slabs are tracked manually;
                                        raw market comparisons apply to raw cards.
                                    </p>
                                )}
                            </div>

                            <div className='space-y-1.5'>
                                <Label htmlFor='wish-note'>Note (optional)</Label>
                                <Input
                                    id='wish-note'
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    placeholder='e.g. Clean centering, Japanese version, etc.'
                                    maxLength={280}
                                />
                            </div>

                            <DialogFooter className='gap-2 sm:gap-0'>
                                <Button
                                    type='button'
                                    variant='ghost'
                                    onClick={() => {
                                        if (mode === 'manage') {
                                            setActiveView('manage');
                                            setActiveEditItem(null);
                                        } else {
                                            onClose();
                                        }
                                    }}
                                >
                                    {mode === 'manage' ? 'Back' : 'Cancel'}
                                </Button>
                                <Button type='submit' disabled={isSubmitting}>
                                    {isSubmitting && (
                                        <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                                    )}
                                    {activeView === 'edit' ? 'Save changes' : 'Add to wishlist'}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Nested "Got It!" conversion dialog */}
            {acquireItem && acquireDefaults && (
                <AddToCollectionModal
                    isOpen
                    onClose={() => setAcquireItem(null)}
                    cardId={cardId}
                    cardName={cardName}
                    initialVariant={acquireDefaults.variant}
                    initialCondition={acquireDefaults.condition}
                    initialGradingCompany={acquireDefaults.gradingCompany}
                    initialGrade={acquireDefaults.grade}
                    initialPurchasePrice={acquireDefaults.purchasePrice}
                    sourceWishlistItemId={acquireItem.id}
                />
            )}
        </>
    );
}
