import { describe, it, expect } from 'vitest';
import { CardCondition, CardVariant, GradingCompany } from '@/prisma/generated/enums';
import {
    GRADER_SCALES,
    DEFAULT_GRADE,
    isValidGrade,
    resolveGradeForCompany,
    normalizeCertNumber,
    formatGradeBadge,
    formatGradeFull,
    getCertLookupUrl,
    getEbaySoldUrl,
    resolveEntryMarketValue,
    matchesConditionFilter
} from '../grading';

describe('GRADER_SCALES & grade validation', () => {
    it('enforces official 9.5 availability per grader', () => {
        expect(isValidGrade(GradingCompany.PSA, '9.5')).toBe(false);
        expect(isValidGrade(GradingCompany.TAG, '9.5')).toBe(false);

        expect(isValidGrade(GradingCompany.BGS, '9.5')).toBe(true);
        expect(isValidGrade(GradingCompany.CGC, '9.5')).toBe(true);
        expect(isValidGrade(GradingCompany.SGC, '9.5')).toBe(true);
    });

    it('enforces official 10 tiers per grader', () => {
        expect(isValidGrade(GradingCompany.PSA, '10')).toBe(true);
        expect(isValidGrade(GradingCompany.PSA, '10-BL')).toBe(false);
        expect(isValidGrade(GradingCompany.PSA, '10-P')).toBe(false);

        expect(isValidGrade(GradingCompany.BGS, '10-BL')).toBe(true);
        expect(isValidGrade(GradingCompany.BGS, '10')).toBe(true);
        expect(isValidGrade(GradingCompany.BGS, '10-P')).toBe(false);

        expect(isValidGrade(GradingCompany.CGC, '10-P')).toBe(true);
        expect(isValidGrade(GradingCompany.CGC, '10')).toBe(true);
        expect(isValidGrade(GradingCompany.CGC, '10-BL')).toBe(false);

        expect(isValidGrade(GradingCompany.SGC, '10-P')).toBe(true);
        expect(isValidGrade(GradingCompany.SGC, '10')).toBe(true);

        expect(isValidGrade(GradingCompany.TAG, '10-P')).toBe(true);
        expect(isValidGrade(GradingCompany.TAG, '10')).toBe(true);
    });

    it('includes AUTH at the bottom for PSA, BGS, CGC, and SGC, and excludes it for TAG', () => {
        for (const company of [
            GradingCompany.PSA,
            GradingCompany.BGS,
            GradingCompany.CGC,
            GradingCompany.SGC
        ]) {
            expect(isValidGrade(company, 'AUTH')).toBe(true);
            const scale = GRADER_SCALES[company];
            expect(scale[scale.length - 1].code).toBe('AUTH');
        }

        expect(isValidGrade(GradingCompany.TAG, 'AUTH')).toBe(false);
        expect(GRADER_SCALES.TAG[GRADER_SCALES.TAG.length - 1].code).toBe('1');
    });

    it('orders scales top-down starting with the highest 10 tier', () => {
        expect(GRADER_SCALES.PSA[0].code).toBe('10');
        expect(GRADER_SCALES.BGS[0].code).toBe('10-BL');
        expect(GRADER_SCALES.BGS[1].code).toBe('10');
        expect(GRADER_SCALES.CGC[0].code).toBe('10-P');
        expect(GRADER_SCALES.SGC[0].code).toBe('10-P');
        expect(GRADER_SCALES.TAG[0].code).toBe('10-P');
    });

    it('preserves valid grades when switching graders and falls back to 10 otherwise', () => {
        expect(resolveGradeForCompany(GradingCompany.BGS, '9')).toBe('9');
        expect(resolveGradeForCompany(GradingCompany.PSA, '9.5')).toBe(DEFAULT_GRADE);
        expect(resolveGradeForCompany(GradingCompany.CGC, '10-BL')).toBe(DEFAULT_GRADE);
        expect(resolveGradeForCompany(GradingCompany.TAG, 'AUTH')).toBe(DEFAULT_GRADE);
        expect(resolveGradeForCompany(GradingCompany.PSA, null)).toBe(DEFAULT_GRADE);
    });
});

describe('formatting & external URL helpers', () => {
    it('formats compact badges and full labels', () => {
        expect(formatGradeBadge(GradingCompany.PSA, '10')).toBe('PSA 10');
        expect(formatGradeBadge(GradingCompany.BGS, '10-BL')).toBe('BGS 10 BL');
        expect(formatGradeBadge(GradingCompany.CGC, '10-P')).toBe('CGC 10 P');
        expect(formatGradeBadge(GradingCompany.PSA, 'AUTH')).toBe('PSA AUTH');

        expect(formatGradeFull(GradingCompany.BGS, '10-BL')).toBe('BGS 10 Black Label');
        expect(formatGradeFull(GradingCompany.BGS, '10')).toBe('BGS 10 Pristine');
        expect(formatGradeFull(GradingCompany.CGC, '10-P')).toBe('CGC 10 Pristine');
        expect(formatGradeFull(GradingCompany.PSA, 'AUTH')).toBe('PSA Authentic');
    });

    it('normalizes cert numbers and builds official lookup URLs', () => {
        expect(normalizeCertNumber('  84729103  ')).toBe('84729103');
        expect(normalizeCertNumber('   ')).toBeNull();
        expect(normalizeCertNumber(null)).toBeNull();

        expect(getCertLookupUrl(GradingCompany.PSA, '84729103')).toBe(
            'https://www.psacard.com/cert/84729103'
        );
        expect(getCertLookupUrl(GradingCompany.BGS, '0012345678')).toBe(
            'https://www.beckett.com/grading/card-lookup?item_id=0012345678&item_type=BGS'
        );
        expect(getCertLookupUrl(GradingCompany.CGC, '4100123456')).toBe(
            'https://www.cgccards.com/certlookup/4100123456/'
        );
        expect(getCertLookupUrl(GradingCompany.SGC, '1234567')).toBe(
            'https://gosgc.com/cert-code-lookup'
        );
        expect(getCertLookupUrl(GradingCompany.TAG, 'V1234567')).toBe(
            'https://my.taggrading.com/card/V1234567'
        );
        expect(getCertLookupUrl(GradingCompany.PSA, '   ')).toBeNull();
    });

    it('builds pre-filled eBay Sold search URLs', () => {
        const url = getEbaySoldUrl({
            cardName: 'Charizard',
            cardNumber: '4',
            setName: 'Base Set',
            variant: CardVariant.FirstEdition,
            gradingCompany: GradingCompany.BGS,
            grade: '10-BL'
        });

        expect(url).toContain('https://www.ebay.com/sch/i.html?_nkw=');
        expect(url).toContain('LH_Sold=1');
        expect(url).toContain('LH_Complete=1');
        expect(decodeURIComponent(url)).toContain(
            'Charizard 4 Base Set 1st Edition BGS 10 Black Label'
        );
    });
});

describe('resolveEntryMarketValue', () => {
    const rawVariants = {
        tcgNearMint: 50,
        tcgNormal: 40,
        tcgHolo: 120,
        tcgReverse: 60,
        tcgFirstEdition: 450
    };

    it('uses variant pricing for raw nearMint entries', () => {
        expect(
            resolveEntryMarketValue(
                { condition: CardCondition.nearMint, variant: CardVariant.Holo },
                rawVariants
            )
        ).toBe(120);

        expect(
            resolveEntryMarketValue(
                { condition: CardCondition.nearMint, variant: CardVariant.FirstEdition },
                rawVariants
            )
        ).toBe(450);
    });

    it('uses customMarketValue for graded entries and never falls back to raw NM price', () => {
        expect(
            resolveEntryMarketValue(
                {
                    condition: CardCondition.graded,
                    variant: CardVariant.Holo,
                    customMarketValue: 850
                },
                rawVariants,
                120
            )
        ).toBe(850);

        // Unpriced slab -> null, NEVER 120 or 50
        expect(
            resolveEntryMarketValue(
                {
                    condition: CardCondition.graded,
                    variant: CardVariant.Holo,
                    customMarketValue: null
                },
                rawVariants,
                120
            )
        ).toBeNull();

        // Explicit $0 custom estimate is respected (not treated as null)
        expect(
            resolveEntryMarketValue(
                {
                    condition: CardCondition.graded,
                    variant: CardVariant.Normal,
                    customMarketValue: 0
                },
                rawVariants,
                50
            )
        ).toBe(0);
    });
});

describe('matchesConditionFilter', () => {
    it('filters raw, all graded, and specific graders accurately', () => {
        const raw = { condition: CardCondition.nearMint, gradingCompany: null };
        const psa = { condition: CardCondition.graded, gradingCompany: GradingCompany.PSA };
        const bgs = { condition: CardCondition.graded, gradingCompany: GradingCompany.BGS };

        expect(matchesConditionFilter(raw, 'raw')).toBe(true);
        expect(matchesConditionFilter(psa, 'raw')).toBe(false);

        expect(matchesConditionFilter(raw, 'graded')).toBe(false);
        expect(matchesConditionFilter(psa, 'graded')).toBe(true);
        expect(matchesConditionFilter(bgs, 'graded')).toBe(true);

        expect(matchesConditionFilter(psa, GradingCompany.PSA)).toBe(true);
        expect(matchesConditionFilter(bgs, GradingCompany.PSA)).toBe(false);
        expect(matchesConditionFilter(raw, GradingCompany.PSA)).toBe(false);
    });
});
