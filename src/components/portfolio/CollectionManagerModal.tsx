'use client';
import { useCallback } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription
} from '@/src/components/ui/dialog';
import { ExternalLink } from 'lucide-react';
import { EditableVariantSelect } from './EditableVariantSelect';
import { EditableConditionSelect } from './EditableConditionSelect';
import { EditablePriceInput } from './EditablePriceInput';
import { EditableEstValueInput } from './EditableEstValueInput';
import { EditableCertInput } from './EditableCertInput';
import {
    EditableAskingPriceInput,
    EditableTradeNoteInput,
    EditableTradeStatusSelect
} from './EditableTradeControls';
import { EditableDate } from './EditableDate';
import { SafeDeleteButton } from './SafeDeleteButton';
import { CardCondition, CardVariant, TradeStatus } from '@/prisma/generated/enums';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { getEbaySoldUrl } from '@/src/shared-types/grading';
import { getTradeStatusAccentBorderClass } from '@/src/shared-types/wishlist';
import { trpc } from '@/src/utils/trpc';

interface CollectionManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    cardId: string;
    cardName: string;
    entryId?: string;
}

const MobileLabel = ({ children }: { children: React.ReactNode }) => (
    <span className='mr-2 text-sm font-semibold text-muted-foreground md:hidden'>{children}</span>
);

export function CollectionManagerModal({
    isOpen,
    onClose,
    cardId,
    cardName,
    entryId
}: CollectionManagerModalProps) {
    const storeEntries = useCollectionStore((state) => state.entries);

    const entries = storeEntries.filter((e) => {
        if (entryId) return e.id === entryId;
        return e.cardId === cardId;
    });

    // We pull the card capabilities from our fast local 21k database
    const cardMap = useCardStore((state) => state.cardMap);
    const sets = useCardStore((state) => state.sets);
    const localCardInfo = cardMap.get(cardId);
    const setName = localCardInfo ? sets[localCardInfo.s]?.name : undefined;
    const cardNumber = localCardInfo?.num;

    const trpcUtils = trpc.useUtils();
    const invalidatePortfolioHistory = useCallback(() => {
        void trpcUtils.collection.getPortfolioHistory.invalidate();
    }, [trpcUtils]);

    const handleDeleted = useCallback(() => {
        invalidatePortfolioHistory();
        if (entryId) {
            onClose();
        }
    }, [invalidatePortfolioHistory, entryId, onClose]);

    const validVariants: CardVariant[] = [];
    if (localCardInfo) {
        if (localCardInfo.hasNormal) validVariants.push(CardVariant.Normal);
        if (localCardInfo.hasHolo) validVariants.push(CardVariant.Holo);
        if (localCardInfo.hasReverse) validVariants.push(CardVariant.Reverse);
        if (localCardInfo.hasFirstEdition) validVariants.push(CardVariant.FirstEdition);
    }
    if (validVariants.length === 0) validVariants.push(CardVariant.Normal);

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className='sm:max-w-5xl'>
                <DialogHeader>
                    <DialogTitle>Manage {cardName}</DialogTitle>
                    <DialogDescription>
                        {entryId
                            ? 'Edit details for this copy.'
                            : 'Manage all copies in your collection.'}
                    </DialogDescription>
                </DialogHeader>

                <div className='max-h-[65vh] space-y-3 overflow-y-auto pr-1'>
                    {/* Desktop Column Header */}
                    {entries.length > 0 && (
                        <div className='hidden px-3 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[19%_19%_34%_18%_10%] md:items-center'>
                            <span>Acquired</span>
                            <span>Variant</span>
                            <span>Condition</span>
                            <span>Price Paid</span>
                            <span className='text-right'>Actions</span>
                        </div>
                    )}

                    {/* Per-Copy Bounded Cards — prevents options from visually blending across copies */}
                    {entries.map((entry) => {
                        const condition = entry.condition ?? CardCondition.nearMint;
                        const tradeStatus = entry.tradeStatus ?? TradeStatus.NONE;
                        const isAvailableForTradeOrSale = tradeStatus !== TradeStatus.NONE;
                        const isGraded =
                            condition === CardCondition.graded &&
                            entry.gradingCompany !== null &&
                            entry.grade !== null;
                        const ebaySoldUrl = isGraded
                            ? getEbaySoldUrl({
                                  cardName,
                                  cardNumber,
                                  setName,
                                  variant: entry.variant,
                                  gradingCompany: entry.gradingCompany!,
                                  grade: entry.grade!
                              })
                            : null;
                        const accentClass = getTradeStatusAccentBorderClass(tradeStatus);

                        return (
                            <div
                                key={entry.id}
                                className={`overflow-hidden rounded-lg border border-border bg-card shadow-sm ${accentClass}`}
                            >
                                {/* Primary Copy Row */}
                                <div className='flex flex-col divide-y divide-border/50 px-4 py-1 md:grid md:grid-cols-[19%_19%_34%_18%_10%] md:items-center md:divide-y-0 md:px-3 md:py-3'>
                                    <div className='flex items-center justify-between py-2.5 md:block md:py-0'>
                                        <MobileLabel>Acquired</MobileLabel>
                                        <EditableDate id={entry.id} date={entry.createdAt} />
                                    </div>

                                    <div className='flex items-center justify-between py-2.5 md:block md:py-0'>
                                        <MobileLabel>Variant</MobileLabel>
                                        <EditableVariantSelect
                                            id={entry.id}
                                            initialVariant={entry.variant || 'Normal'}
                                            validVariants={validVariants}
                                        />
                                    </div>

                                    <div className='flex items-center justify-between py-2.5 md:block md:py-0'>
                                        <MobileLabel>Condition</MobileLabel>
                                        <EditableConditionSelect
                                            id={entry.id}
                                            condition={condition}
                                            gradingCompany={entry.gradingCompany}
                                            grade={entry.grade}
                                            certNumber={entry.certNumber}
                                            customMarketValue={entry.customMarketValue}
                                            onMutated={invalidatePortfolioHistory}
                                        />
                                    </div>

                                    <div className='flex items-center justify-between py-2.5 md:block md:py-0'>
                                        <MobileLabel>Cost</MobileLabel>
                                        <EditablePriceInput
                                            id={entry.id}
                                            initialPrice={Number(entry.purchasePrice)}
                                            onMutated={invalidatePortfolioHistory}
                                        />
                                    </div>

                                    {/* Mobile-only Availability & Trade Details */}
                                    <div className='flex items-center justify-between py-2.5 md:hidden'>
                                        <MobileLabel>Availability</MobileLabel>
                                        <EditableTradeStatusSelect
                                            id={entry.id}
                                            tradeStatus={tradeStatus}
                                        />
                                    </div>
                                    {isAvailableForTradeOrSale && (
                                        <>
                                            <div className='flex items-center justify-between py-2.5 md:hidden'>
                                                <MobileLabel>Asking / Trade value</MobileLabel>
                                                <EditableAskingPriceInput
                                                    id={entry.id}
                                                    initialValue={entry.askingPrice ?? null}
                                                />
                                            </div>
                                            <div className='flex items-center justify-between py-2.5 md:hidden'>
                                                <MobileLabel>Note</MobileLabel>
                                                <EditableTradeNoteInput
                                                    id={entry.id}
                                                    initialNote={entry.tradeNote ?? null}
                                                />
                                            </div>
                                        </>
                                    )}

                                    {/* Mobile-only Graded Details */}
                                    {isGraded && (
                                        <>
                                            <div className='flex items-center justify-between py-2.5 md:hidden'>
                                                <MobileLabel>Est. Value</MobileLabel>
                                                <EditableEstValueInput
                                                    id={entry.id}
                                                    initialValue={entry.customMarketValue}
                                                    onMutated={invalidatePortfolioHistory}
                                                />
                                            </div>
                                            <div className='flex items-center justify-between py-2.5 md:hidden'>
                                                <MobileLabel>Cert #</MobileLabel>
                                                <EditableCertInput
                                                    id={entry.id}
                                                    gradingCompany={entry.gradingCompany!}
                                                    initialCert={entry.certNumber}
                                                />
                                            </div>
                                            <div className='flex items-center justify-between py-2.5 md:hidden'>
                                                <MobileLabel>Comps</MobileLabel>
                                                {ebaySoldUrl && (
                                                    <a
                                                        href={ebaySoldUrl}
                                                        target='_blank'
                                                        rel='noopener noreferrer'
                                                        className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline'
                                                    >
                                                        eBay Sold
                                                        <ExternalLink className='h-3 w-3' />
                                                    </a>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    <div className='flex items-center justify-between py-2.5 md:justify-end md:py-0'>
                                        <span className='text-sm font-semibold text-muted-foreground md:hidden'>
                                            Actions
                                        </span>
                                        <div className='md:hidden'>
                                            <SafeDeleteButton
                                                id={entry.id}
                                                onDelete={handleDeleted}
                                            />
                                        </div>
                                        <div className='hidden justify-end md:flex'>
                                            <SafeDeleteButton
                                                id={entry.id}
                                                compact
                                                onDelete={handleDeleted}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Desktop-only Attached Footer Strip for THIS Copy */}
                                <div className='hidden flex-col gap-1.5 border-t border-border/60 bg-muted/35 px-3 py-2 md:flex'>
                                    <div className='flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                                        <div className='inline-flex items-center gap-2'>
                                            <span className='font-medium'>Availability:</span>
                                            <EditableTradeStatusSelect
                                                id={entry.id}
                                                tradeStatus={tradeStatus}
                                            />
                                        </div>

                                        {isAvailableForTradeOrSale && (
                                            <>
                                                <span aria-hidden='true'>·</span>
                                                <div className='inline-flex items-center gap-1'>
                                                    <span className='font-medium'>
                                                        Asking / Trade value:
                                                    </span>
                                                    <EditableAskingPriceInput
                                                        id={entry.id}
                                                        initialValue={entry.askingPrice ?? null}
                                                    />
                                                </div>

                                                <span aria-hidden='true'>·</span>
                                                <div className='inline-flex items-center gap-1'>
                                                    <span className='font-medium'>Note:</span>
                                                    <EditableTradeNoteInput
                                                        id={entry.id}
                                                        initialNote={entry.tradeNote ?? null}
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {isGraded && (
                                        <div className='flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/50 pt-1.5 text-xs text-muted-foreground'>
                                            <div className='inline-flex items-center gap-1'>
                                                <span className='font-medium'>Est. Value:</span>
                                                <EditableEstValueInput
                                                    id={entry.id}
                                                    initialValue={entry.customMarketValue}
                                                    onMutated={invalidatePortfolioHistory}
                                                />
                                            </div>

                                            <span aria-hidden='true'>·</span>

                                            <div className='inline-flex items-center gap-1'>
                                                <span className='font-medium'>Cert #:</span>
                                                <EditableCertInput
                                                    id={entry.id}
                                                    gradingCompany={entry.gradingCompany!}
                                                    initialCert={entry.certNumber}
                                                />
                                            </div>

                                            <span aria-hidden='true'>·</span>

                                            {ebaySoldUrl && (
                                                <a
                                                    href={ebaySoldUrl}
                                                    target='_blank'
                                                    rel='noopener noreferrer'
                                                    className='inline-flex items-center gap-1 font-medium text-primary hover:underline'
                                                >
                                                    eBay Sold
                                                    <ExternalLink className='h-3 w-3' />
                                                </a>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {entries.length === 0 && (
                        <div className='rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground'>
                            No copies found.
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
