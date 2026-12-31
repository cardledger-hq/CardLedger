'use client';

import { CardCondition, CardVariant, TradeStatus } from '@/prisma/generated/enums';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { EditableVariantSelect } from '@/src/components/portfolio/EditableVariantSelect';
import { EditableConditionSelect } from '@/src/components/portfolio/EditableConditionSelect';
import {
    EditableAskingPriceInput,
    EditableTradeNoteInput,
    EditableTradeStatusSelect
} from '@/src/components/portfolio/EditableTradeControls';
import type { CollectionEntryDetailItem } from './CollectionEntryDetailModal';

const ALL_VARIANTS: CardVariant[] = [
    CardVariant.Normal,
    CardVariant.Holo,
    CardVariant.Reverse,
    CardVariant.FirstEdition
];

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className='flex items-center justify-between gap-3 py-1.5'>
            <span className='text-[11px] font-medium text-muted-foreground'>{label}</span>
            <div className='min-w-0'>{children}</div>
        </div>
    );
}

/**
 * Owner-only inline editor for the trade-surface fields of a copy
 * (variant, condition/grade, availability, asking price, trade note).
 * Reuses the dashboard's self-saving `Editable*` inputs so every change
 * persists through `collectionStore.updateEntry` immediately.
 * Cert number & cost basis intentionally stay dashboard-only.
 */
export function CollectionEntryEditPanel({
    item,
    onMutated
}: {
    item: CollectionEntryDetailItem;
    onMutated?: () => void;
}) {
    const liveEntry = useCollectionStore((s) => s.entries.find((e) => e.id === item.id));

    const variant = liveEntry?.variant ?? item.variant ?? CardVariant.Normal;
    const condition = liveEntry?.condition ?? item.condition ?? CardCondition.nearMint;
    const gradingCompany = liveEntry?.gradingCompany ?? item.gradingCompany ?? null;
    const grade = liveEntry?.grade ?? item.grade ?? null;
    const certNumber = liveEntry?.certNumber ?? null;
    const customMarketValue = liveEntry?.customMarketValue ?? null;
    const tradeStatus = liveEntry?.tradeStatus ?? item.tradeStatus;
    const askingPrice =
        liveEntry?.askingPrice !== undefined ? liveEntry.askingPrice : item.askingPrice;
    const tradeNote = liveEntry?.tradeNote !== undefined ? liveEntry.tradeNote : item.tradeNote;

    const validVariants =
        item.availableVariants && item.availableVariants.length > 0
            ? item.availableVariants
            : ALL_VARIANTS;

    return (
        <div className='space-y-1 rounded-lg border border-border/70 bg-muted/20 p-2.5'>
            <p className='pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'>
                Edit listing — changes save instantly
            </p>
            <FieldRow label='Variant'>
                <EditableVariantSelect
                    id={item.id}
                    initialVariant={variant}
                    validVariants={validVariants}
                />
            </FieldRow>
            <FieldRow label='Condition'>
                <EditableConditionSelect
                    id={item.id}
                    condition={condition}
                    gradingCompany={gradingCompany}
                    grade={grade}
                    certNumber={certNumber}
                    customMarketValue={customMarketValue}
                    onMutated={onMutated}
                />
            </FieldRow>
            <FieldRow label='Availability'>
                <EditableTradeStatusSelect id={item.id} tradeStatus={tradeStatus} />
            </FieldRow>
            {tradeStatus !== TradeStatus.NONE && (
                <>
                    <FieldRow label='Asking / Trade value'>
                        <EditableAskingPriceInput id={item.id} initialValue={askingPrice} />
                    </FieldRow>
                    <FieldRow label='Trade note'>
                        <EditableTradeNoteInput id={item.id} initialNote={tradeNote} />
                    </FieldRow>
                </>
            )}
        </div>
    );
}
