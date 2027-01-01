import { CardCondition, CardVariant, GradingCompany } from '@/prisma/generated/enums';
import { CardPrices } from './price-api';

export const GRADING_COMPANIES: readonly GradingCompany[] = [
    GradingCompany.PSA,
    GradingCompany.BGS,
    GradingCompany.CGC,
    GradingCompany.SGC,
    GradingCompany.TAG
] as const;

export const DEFAULT_GRADE = '10';

export interface GradeOption {
    /** Normalized grade code stored in DB (e.g. "10", "10-BL", "10-P", "9.5", "AUTH") */
    code: string;
    /** Display label inside selectors (e.g. "10 Black Label", "10 Pristine", "10", "Authentic") */
    label: string;
    /** Compact suffix for card tile and table pills (e.g. "10 BL", "10 P", "10", "AUTH") */
    shortLabel: string;
    /** Search phrase used in external comp queries (e.g. "10 Black Label", "Authentic") */
    searchTerm: string;
}

const LOWER_HALF_GRADES: readonly string[] = [
    '9',
    '8.5',
    '8',
    '7.5',
    '7',
    '6.5',
    '6',
    '5.5',
    '5',
    '4.5',
    '4',
    '3.5',
    '3',
    '2.5',
    '2',
    '1.5',
    '1'
];

function numericOptions(codes: readonly string[]): GradeOption[] {
    return codes.map((code) => ({
        code,
        label: code,
        shortLabel: code,
        searchTerm: code
    }));
}

const AUTH_OPTION: GradeOption = {
    code: 'AUTH',
    label: 'Authentic',
    shortLabel: 'AUTH',
    searchTerm: 'Authentic'
};

/**
 * Verified official grading scales per company, ordered top-down (10 -> 1, then AUTH)
 * so the highest-frequency slabs sit at the top of dropdowns without scrolling.
 * Must stay in sync with the Postgres CHECK constraint on CollectionEntry.
 */
export const GRADER_SCALES: Record<GradingCompany, readonly GradeOption[]> = {
    [GradingCompany.PSA]: [
        { code: '10', label: '10', shortLabel: '10', searchTerm: '10' },
        ...numericOptions(LOWER_HALF_GRADES),
        AUTH_OPTION
    ],
    [GradingCompany.BGS]: [
        { code: '10-BL', label: '10 Black Label', shortLabel: '10 BL', searchTerm: '10 Black Label' },
        { code: '10', label: '10 Pristine', shortLabel: '10', searchTerm: '10 Pristine' },
        { code: '9.5', label: '9.5', shortLabel: '9.5', searchTerm: '9.5' },
        ...numericOptions(LOWER_HALF_GRADES),
        AUTH_OPTION
    ],
    [GradingCompany.CGC]: [
        { code: '10-P', label: '10 Pristine', shortLabel: '10 P', searchTerm: '10 Pristine' },
        { code: '10', label: '10', shortLabel: '10', searchTerm: '10' },
        { code: '9.5', label: '9.5', shortLabel: '9.5', searchTerm: '9.5' },
        ...numericOptions(LOWER_HALF_GRADES),
        AUTH_OPTION
    ],
    [GradingCompany.SGC]: [
        { code: '10-P', label: '10 Pristine', shortLabel: '10 P', searchTerm: '10 Pristine' },
        { code: '10', label: '10', shortLabel: '10', searchTerm: '10' },
        { code: '9.5', label: '9.5', shortLabel: '9.5', searchTerm: '9.5' },
        ...numericOptions(LOWER_HALF_GRADES),
        AUTH_OPTION
    ],
    [GradingCompany.TAG]: [
        { code: '10-P', label: '10 Pristine', shortLabel: '10 P', searchTerm: '10 Pristine' },
        { code: '10', label: '10', shortLabel: '10', searchTerm: '10' },
        ...numericOptions(LOWER_HALF_GRADES)
    ]
};

const VALID_GRADE_SETS: Record<GradingCompany, ReadonlySet<string>> = {
    [GradingCompany.PSA]: new Set(GRADER_SCALES.PSA.map((g) => g.code)),
    [GradingCompany.BGS]: new Set(GRADER_SCALES.BGS.map((g) => g.code)),
    [GradingCompany.CGC]: new Set(GRADER_SCALES.CGC.map((g) => g.code)),
    [GradingCompany.SGC]: new Set(GRADER_SCALES.SGC.map((g) => g.code)),
    [GradingCompany.TAG]: new Set(GRADER_SCALES.TAG.map((g) => g.code))
};

export function isGradingCompany(value: unknown): value is GradingCompany {
    return typeof value === 'string' && (GRADING_COMPANIES as readonly string[]).includes(value);
}

export function isValidGrade(
    company: GradingCompany | null | undefined,
    grade: string | null | undefined
): boolean {
    if (!company || !grade) return false;
    return VALID_GRADE_SETS[company]?.has(grade) ?? false;
}

export function getGradeOption(
    company: GradingCompany | null | undefined,
    grade: string | null | undefined
): GradeOption | undefined {
    if (!company || !grade) return undefined;
    return GRADER_SCALES[company]?.find((g) => g.code === grade);
}

/**
 * When switching grading companies, preserve the current grade if valid for the
 * target company; otherwise fall back to DEFAULT_GRADE ("10").
 */
export function resolveGradeForCompany(
    company: GradingCompany,
    currentGrade?: string | null
): string {
    if (currentGrade && isValidGrade(company, currentGrade)) {
        return currentGrade;
    }
    return DEFAULT_GRADE;
}

export function normalizeCertNumber(certNumber: string | null | undefined): string | null {
    if (certNumber === null || certNumber === undefined) return null;
    const trimmed = certNumber.trim();
    return trimmed.length > 0 ? trimmed : null;
}

/** Compact pill text: e.g. "PSA 10", "BGS 10 BL", "CGC 10 P", "PSA AUTH" */
export function formatGradeBadge(
    company: GradingCompany | null | undefined,
    grade: string | null | undefined
): string {
    if (!company || !grade) return 'Graded';
    const option = getGradeOption(company, grade);
    return `${company} ${option ? option.shortLabel : grade}`;
}

/** Display label for a raw (ungraded) copy — single source of the string. */
export const RAW_CONDITION_LABEL = 'Raw (NM)';

/** Condition display label: grade badge for slabs, RAW_CONDITION_LABEL otherwise. */
export function formatConditionLabel(
    condition: CardCondition | null | undefined,
    gradingCompany: GradingCompany | null | undefined,
    grade: string | null | undefined
): string {
    return condition === CardCondition.graded && gradingCompany && grade
        ? formatGradeBadge(gradingCompany, grade)
        : RAW_CONDITION_LABEL;
}

/** Full readable label: e.g. "PSA 10", "BGS 10 Black Label", "CGC 10 Pristine" */
export function formatGradeFull(
    company: GradingCompany | null | undefined,
    grade: string | null | undefined
): string {
    if (!company || !grade) return 'Graded';
    const option = getGradeOption(company, grade);
    return `${company} ${option ? option.label : grade}`;
}

/** Accent classes for grade pills (high contrast in both light/dark and over card art). */
export function getGradePillClassName(
    company: GradingCompany | null | undefined,
    grade: string | null | undefined
): string {
    if (company === GradingCompany.BGS && grade === '10-BL') {
        return 'border-amber-400/70 bg-zinc-950/95 text-amber-300';
    }
    if (grade === '10-P' || (company === GradingCompany.BGS && grade === '10')) {
        return 'border-amber-400/60 bg-amber-950/90 text-amber-200';
    }
    if (grade === '10') {
        return 'border-sky-400/50 bg-slate-900/90 text-sky-200';
    }
    return 'border-white/20 bg-zinc-900/90 text-zinc-100';
}

/**
 * Official certification lookup URL for a graded slab.
 * Returns null if certNumber is empty/blank.
 */
export function getCertLookupUrl(
    company: GradingCompany | null | undefined,
    certNumber: string | null | undefined
): string | null {
    const clean = normalizeCertNumber(certNumber);
    if (!company || !clean) return null;

    const encoded = encodeURIComponent(clean);
    switch (company) {
        case GradingCompany.PSA:
            return `https://www.psacard.com/cert/${encoded}`;
        case GradingCompany.BGS:
            return `https://www.beckett.com/grading/card-lookup?item_id=${encoded}&item_type=BGS`;
        case GradingCompany.CGC:
            return `https://www.cgccards.com/certlookup/${encoded}/`;
        case GradingCompany.SGC:
            return 'https://gosgc.com/cert-code-lookup';
        case GradingCompany.TAG:
            return `https://my.taggrading.com/card/${encoded}`;
    }
}

export interface EbaySoldQueryParams {
    cardName: string;
    cardNumber?: string | null;
    setName?: string | null;
    variant?: CardVariant | string | null;
    gradingCompany: GradingCompany;
    grade: string;
}

/** Pre-filled eBay Sold & Completed listings search URL (zero API calls). */
export function getEbaySoldUrl({
    cardName,
    cardNumber,
    setName,
    variant,
    gradingCompany,
    grade
}: EbaySoldQueryParams): string {
    const parts: string[] = [cardName.trim()];
    if (cardNumber) parts.push(cardNumber.trim());
    if (setName) parts.push(setName.trim());

    if (variant === CardVariant.FirstEdition) {
        parts.push('1st Edition');
    } else if (variant === CardVariant.Reverse) {
        parts.push('Reverse Holo');
    } else if (variant === CardVariant.Holo) {
        parts.push('Holo');
    }

    const option = getGradeOption(gradingCompany, grade);
    parts.push(gradingCompany, option ? option.searchTerm : grade);

    const query = parts.filter(Boolean).join(' ');
    return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&LH_Sold=1&LH_Complete=1`;
}

export interface EntryValuationInput {
    condition?: CardCondition | null;
    variant?: CardVariant | string | null;
    customMarketValue?: number | null;
}

/**
 * Single source of truth for resolving an entry's current market value (USD).
 * - Graded entries ONLY use customMarketValue (returns null when unset — never raw NM).
 * - Raw (nearMint) entries use variant-specific TCGdex/TCGplayer pricing with NM fallback.
 *
 * Intentionally separate from wishlist.ts resolveVariantRawPrice and
 * portfolioService getPriceForVariant (D4 semantic split): entry valuation
 * ends in `fallbackRawPrice ?? 0` (portfolio totals treat unpriced as 0) and
 * counts a null variant as Normal; the wishlist resolver returns null when
 * unpriced and rejects non-finite/<=0 fallbacks.
 */
export function resolveEntryMarketValue(
    entry: EntryValuationInput,
    cardVariants: CardPrices | null | undefined,
    fallbackRawPrice?: number | null
): number | null {
    const condition = entry.condition ?? CardCondition.nearMint;

    if (condition === CardCondition.graded) {
        return typeof entry.customMarketValue === 'number' &&
            Number.isFinite(entry.customMarketValue)
            ? entry.customMarketValue
            : null;
    }

    if (cardVariants) {
        const variantType = entry.variant || CardVariant.Normal;
        const priceKey = `tcg${variantType}` as keyof CardPrices;
        const specificPrice = cardVariants[priceKey];
        if (typeof specificPrice === 'number') return specificPrice;

        const fallback =
            cardVariants.tcgNearMint ??
            cardVariants.tcgNormal ??
            cardVariants.tcgHolo ??
            cardVariants.tcgReverse ??
            cardVariants.tcgFirstEdition;
        if (typeof fallback === 'number') return fallback;
    }

    return typeof fallbackRawPrice === 'number' ? fallbackRawPrice : 0;
}

export type ConditionFilterValue = 'raw' | 'graded' | GradingCompany;

export function matchesConditionFilter(
    entry: { condition?: CardCondition | null; gradingCompany?: GradingCompany | null },
    filter: string | undefined
): boolean {
    if (!filter) return true;
    const condition = entry.condition ?? CardCondition.nearMint;
    if (filter === 'raw') return condition === CardCondition.nearMint;
    if (filter === 'graded') return condition === CardCondition.graded;
    if (isGradingCompany(filter)) {
        return condition === CardCondition.graded && entry.gradingCompany === filter;
    }
    return true;
}

/**
 * Honest placeholder when a copy has no market value: raw cards without market
 * stats vs. graded slabs (which only price from a custom slab estimate).
 */
export function getMarketValueFallbackLabel(
    condition: CardCondition | null | undefined
): string {
    return condition === CardCondition.graded ? 'Unpriced slab' : 'No market data';
}
