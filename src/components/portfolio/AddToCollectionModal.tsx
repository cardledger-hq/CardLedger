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
    TradeStatus
} from '@/prisma/generated/enums';
import { FrontendCollectionEntry, useCollectionStore } from '@/src/lib/store/collectionStore';
import { collectionCreateBarrier } from '@/src/lib/store/storeUtils';
import { useWishlistStore } from '@/src/lib/store/wishlistStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { useMarketStore } from '@/src/lib/store/marketStore';
import {
    CURRENCIES,
    useConvertToUsd,
    useCurrencyStore
} from '@/src/lib/store/currencyStore';
import {
    DEFAULT_GRADE,
    GRADER_SCALES,
    GRADING_COMPANIES,
    resolveGradeForCompany
} from '@/src/shared-types/grading';
import {
    getAvailableCardVariants,
    resolveVariantRawPrice,
    TRADE_STATUS_LABELS,
    VARIANT_DISPLAY_LABELS
} from '@/src/shared-types/wishlist';
import { trpc } from '@/src/utils/trpc';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';

export interface AddToCollectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    cardId: string;
    cardName: string;
    initialVariant?: CardVariant;
    initialCondition?: CardCondition;
    initialGradingCompany?: GradingCompany | null;
    initialGrade?: string | null;
    /** USD amount used to seed Price Paid */
    initialPurchasePrice?: number | null;
    /** When opened from Wishlist "Got It!", removes this item if checkbox stays checked */
    sourceWishlistItemId?: string;
    onAdded?: (createdEntry?: FrontendCollectionEntry) => void;
}

export function AddToCollectionModal(props: AddToCollectionModalProps) {
    if (!props.isOpen) return null;

    const modalKey = [
        props.cardId,
        props.initialVariant ?? '',
        props.initialCondition ?? CardCondition.nearMint,
        props.initialGradingCompany ?? '',
        props.initialGrade ?? '',
        props.initialPurchasePrice ?? '',
        props.sourceWishlistItemId ?? ''
    ].join('|');

    return <AddToCollectionModalContent key={modalKey} {...props} />;
}

function AddToCollectionModalContent({
    isOpen,
    onClose,
    cardId,
    cardName,
    initialVariant,
    initialCondition = CardCondition.nearMint,
    initialGradingCompany = null,
    initialGrade = null,
    initialPurchasePrice,
    sourceWishlistItemId,
    onAdded
}: AddToCollectionModalProps) {
    const addEntry = useCollectionStore((s) => s.addEntry);
    const removeWishlistItem = useWishlistStore((s) => s.removeItem);
    const localCard = useCardStore((s) => s.cardMap.get(cardId));
    const cardPrices = useMarketStore((s) => s.prices[cardId]);
    const currency = useCurrencyStore((s) => s.currency);
    const convertToUsd = useConvertToUsd();
    const trpcUtils = trpc.useUtils();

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

    const defaultVariant =
        initialVariant && availableVariants.includes(initialVariant)
            ? initialVariant
            : availableVariants[0];

    const defaultCompany = initialGradingCompany ?? GradingCompany.PSA;

    const [variant, setVariant] = useState<CardVariant>(defaultVariant);
    const [condition, setCondition] = useState<CardCondition>(initialCondition);
    const [gradingCompany, setGradingCompany] = useState<GradingCompany>(defaultCompany);
    const [grade, setGrade] = useState<string>(() =>
        resolveGradeForCompany(defaultCompany, initialGrade ?? DEFAULT_GRADE)
    );
    const [certNumber, setCertNumber] = useState('');
    const [customMarketInput, setCustomMarketInput] = useState('');
    const [priceInput, setPriceInput] = useState<string>(() => {
        const seedUsd =
            initialPurchasePrice !== undefined && initialPurchasePrice !== null
                ? initialPurchasePrice
                : (resolveVariantRawPrice(defaultVariant, cardPrices) ?? 0);
        return toLocalInputString(seedUsd);
    });
    const [priceDirty, setPriceDirty] = useState(false);
    const [tradeStatus, setTradeStatus] = useState<TradeStatus>(TradeStatus.NONE);
    const [askingPriceInput, setAskingPriceInput] = useState('');
    const [tradeNote, setTradeNote] = useState('');
    const [removeFromWishlist, setRemoveFromWishlist] = useState(Boolean(sourceWishlistItemId));
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleVariantChange = (next: CardVariant) => {
        setVariant(next);
        if (!priceDirty && condition === CardCondition.nearMint) {
            const nextPrice = resolveVariantRawPrice(next, cardPrices);
            if (nextPrice !== null) {
                setPriceInput(toLocalInputString(nextPrice));
            }
        }
    };

    const handleCompanyChange = (nextCompany: GradingCompany) => {
        setGradingCompany(nextCompany);
        setGrade((prev) => resolveGradeForCompany(nextCompany, prev));
    };

    const parseOptionalUsd = (raw: string): number | null | 'invalid' => {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) return 'invalid';
        return currency === 'USD' ? parsed : convertToUsd(parsed, currency);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const purchaseUsd = parseOptionalUsd(priceInput);
        if (purchaseUsd === 'invalid') {
            toast.error('Enter a valid non-negative price paid.');
            return;
        }

        const isGraded = condition === CardCondition.graded;
        const customMarketUsd = isGraded ? parseOptionalUsd(customMarketInput) : null;
        if (customMarketUsd === 'invalid') {
            toast.error('Enter a valid non-negative estimated value.');
            return;
        }

        const askingUsd =
            tradeStatus !== TradeStatus.NONE ? parseOptionalUsd(askingPriceInput) : null;
        if (askingUsd === 'invalid') {
            toast.error('Enter a valid non-negative asking price.');
            return;
        }

        setIsSubmitting(true);
        try {
            const created = await addEntry({
                cardId,
                variant,
                purchasePrice: purchaseUsd ?? 0,
                condition,
                gradingCompany: isGraded ? gradingCompany : null,
                grade: isGraded ? grade : null,
                certNumber: isGraded ? certNumber.trim() || null : null,
                customMarketValue: isGraded ? customMarketUsd : null,
                tradeStatus,
                askingPrice: askingUsd,
                tradeNote: tradeNote.trim() || null
            });

            if (created === null) {
                return;
            }

            // addEntry resolves with the optimistic row at 0ms while the server
            // mutation runs in the background. Wait for it to land (or be durably
            // queued offline) before destroying the wishlist item — otherwise a
            // server-side rejection drops the collection row *and* the wishlist
            // item. (A1)
            const createOutcome = await collectionCreateBarrier.waitFor(created.id);
            if (createOutcome === 'aborted') {
                return;
            }

            if (sourceWishlistItemId && removeFromWishlist) {
                // removeWishlistItem rethrows on permanent failure (B5); its
                // store already toasts the error, so swallow here and still
                // report the successful add below.
                try {
                    await removeWishlistItem(sourceWishlistItemId);
                } catch {
                    // handled by wishlist store toast
                }
            }

            void trpcUtils.collection.getPortfolioHistory.invalidate();
            toast.success(
                sourceWishlistItemId && removeFromWishlist
                    ? 'Added to collection and removed from wishlist'
                    : 'Added to collection'
            );
            onAdded?.(created ?? undefined);
            onClose();
        } catch {
            // Store rolls back and displays error toast
        } finally {
            setIsSubmitting(false);
        }
    };

    const currencySymbol = CURRENCIES[currency].symbol;
    const isGraded = condition === CardCondition.graded;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-md'>
                <DialogHeader>
                    <DialogTitle>
                        {sourceWishlistItemId ? `Got it — ${cardName}` : `Add ${cardName}`}
                    </DialogTitle>
                    <DialogDescription>
                        {sourceWishlistItemId
                            ? 'Confirm copy details to move this card into your collection.'
                            : 'Choose variant, condition, price paid, and optional trade status.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className='space-y-4'>
                    {/* Variant & Condition row */}
                    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                        <div className='space-y-1.5'>
                            <Label htmlFor='add-col-variant'>Variant</Label>
                            <Select
                                value={variant}
                                onValueChange={(v) => handleVariantChange(v as CardVariant)}
                            >
                                <SelectTrigger id='add-col-variant'>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableVariants.map((v) => (
                                        <SelectItem key={v} value={v}>
                                            {VARIANT_DISPLAY_LABELS[v]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className='space-y-1.5'>
                            <Label>Condition</Label>
                            <div className='grid grid-cols-2 rounded-md border border-border bg-muted/40 p-0.5'>
                                <button
                                    type='button'
                                    onClick={() => setCondition(CardCondition.nearMint)}
                                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors ${
                                        !isGraded
                                            ? 'bg-card text-foreground shadow-sm'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    Raw (NM)
                                </button>
                                <button
                                    type='button'
                                    onClick={() => setCondition(CardCondition.graded)}
                                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors ${
                                        isGraded
                                            ? 'bg-card text-foreground shadow-sm'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    Graded
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Graded slab fields */}
                    {isGraded && (
                        <div className='space-y-3 rounded-lg border border-border bg-muted/30 p-3'>
                            <div className='grid grid-cols-2 gap-3'>
                                <div className='space-y-1.5'>
                                    <Label htmlFor='add-col-grader'>Grader</Label>
                                    <Select
                                        value={gradingCompany}
                                        onValueChange={(v) =>
                                            handleCompanyChange(v as GradingCompany)
                                        }
                                    >
                                        <SelectTrigger id='add-col-grader'>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {GRADING_COMPANIES.map((company) => (
                                                <SelectItem key={company} value={company}>
                                                    {company}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className='space-y-1.5'>
                                    <Label htmlFor='add-col-grade'>Grade</Label>
                                    <Select value={grade} onValueChange={setGrade}>
                                        <SelectTrigger id='add-col-grade'>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {GRADER_SCALES[gradingCompany].map((opt) => (
                                                <SelectItem key={opt.code} value={opt.code}>
                                                    {opt.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className='grid grid-cols-2 gap-3'>
                                <div className='space-y-1.5'>
                                    <Label htmlFor='add-col-cert'>Cert # (optional)</Label>
                                    <Input
                                        id='add-col-cert'
                                        value={certNumber}
                                        onChange={(e) => setCertNumber(e.target.value)}
                                        placeholder='e.g. 94820112'
                                        maxLength={64}
                                    />
                                </div>

                                <div className='space-y-1.5'>
                                    <Label htmlFor='add-col-est'>Est. value ({currency})</Label>
                                    <div className='relative'>
                                        <span className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground'>
                                            {currencySymbol}
                                        </span>
                                        <Input
                                            id='add-col-est'
                                            type='number'
                                            min='0'
                                            step='any'
                                            value={customMarketInput}
                                            onChange={(e) => setCustomMarketInput(e.target.value)}
                                            placeholder='Optional'
                                            className='pl-6 tabular-nums'
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Price paid & Trade status */}
                    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                        <div className='space-y-1.5'>
                            <Label htmlFor='add-col-price'>Price paid ({currency})</Label>
                            <div className='relative'>
                                <span className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground'>
                                    {currencySymbol}
                                </span>
                                <Input
                                    id='add-col-price'
                                    type='number'
                                    min='0'
                                    step='any'
                                    value={priceInput}
                                    onChange={(e) => {
                                        setPriceInput(e.target.value);
                                        setPriceDirty(true);
                                    }}
                                    className='pl-6 tabular-nums'
                                />
                            </div>
                        </div>

                        <div className='space-y-1.5'>
                            <Label htmlFor='add-col-trade'>Availability</Label>
                            <Select
                                value={tradeStatus}
                                onValueChange={(v) => setTradeStatus(v as TradeStatus)}
                            >
                                <SelectTrigger id='add-col-trade'>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.values(TradeStatus) as TradeStatus[]).map((status) => (
                                        <SelectItem key={status} value={status}>
                                            {TRADE_STATUS_LABELS[status]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Optional asking price & trade note when marked For Trade / Sale */}
                    {tradeStatus !== TradeStatus.NONE && (
                        <div className='grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2'>
                            <div className='space-y-1.5'>
                                <Label htmlFor='add-col-asking'>
                                    Asking / Trade value ({currency}, optional)
                                </Label>
                                <div className='relative'>
                                    <span className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground'>
                                        {currencySymbol}
                                    </span>
                                    <Input
                                        id='add-col-asking'
                                        type='number'
                                        min='0'
                                        step='any'
                                        value={askingPriceInput}
                                        onChange={(e) => setAskingPriceInput(e.target.value)}
                                        placeholder='Open to offers'
                                        className='pl-6 tabular-nums'
                                    />
                                </div>
                            </div>

                            <div className='space-y-1.5'>
                                <Label htmlFor='add-col-note'>Note (optional)</Label>
                                <Input
                                    id='add-col-note'
                                    value={tradeNote}
                                    onChange={(e) => setTradeNote(e.target.value)}
                                    placeholder='e.g. Minty, swirl'
                                    maxLength={280}
                                />
                            </div>
                        </div>
                    )}

                    {/* Remove from wishlist checkbox when converting via "Got It!" */}
                    {sourceWishlistItemId && (
                        <label className='flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm'>
                            <input
                                type='checkbox'
                                checked={removeFromWishlist}
                                onChange={(e) => setRemoveFromWishlist(e.target.checked)}
                                className='h-4 w-4 accent-primary'
                            />
                            <span>Remove from wishlist after adding</span>
                        </label>
                    )}

                    <DialogFooter className='gap-2 sm:gap-0'>
                        <Button type='button' variant='ghost' onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type='submit' disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                            Add to collection
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
