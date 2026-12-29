import { describe, it, expect } from 'vitest';
import { CardCondition, CardVariant, GradingCompany } from '@/prisma/generated/enums';
import {
    analyzeBinderResize,
    computeBinderResizeMoves,
    findNextAvailableSlotIndex,
    getSlotCoordinates,
    getSlotIndexFromCoordinates,
    isValidBinderDimensions,
    isValidCustomSlug,
    normalizeDesiredGrading,
    resolveUniqueBinderSlug,
    slugifyBinderName
} from '../binder';

describe('binder slot geometry & presets', () => {
    it('validates allowed presets only (2x2, 3x3, 4x3)', () => {
        expect(isValidBinderDimensions(2, 2)).toBe(true);
        expect(isValidBinderDimensions(3, 3)).toBe(true);
        expect(isValidBinderDimensions(4, 3)).toBe(true);
        expect(isValidBinderDimensions(4, 4)).toBe(false);
        expect(isValidBinderDimensions(3, 4)).toBe(false);
        expect(isValidBinderDimensions(1, 1)).toBe(false);
    });

    it('derives (page, row, col) deterministically from slotIndex and round-trips', () => {
        expect(getSlotCoordinates(0, 3, 3)).toEqual({
            page: 0,
            posInPage: 0,
            row: 0,
            col: 0,
            slotsPerPage: 9
        });
        expect(getSlotCoordinates(8, 3, 3)).toEqual({
            page: 0,
            posInPage: 8,
            row: 2,
            col: 2,
            slotsPerPage: 9
        });
        expect(getSlotCoordinates(10, 3, 3)).toEqual({
            page: 1,
            posInPage: 1,
            row: 0,
            col: 1,
            slotsPerPage: 9
        });
        expect(getSlotIndexFromCoordinates(1, 0, 1, 3, 3)).toBe(10);
        expect(getSlotIndexFromCoordinates(2, 2, 3, 4, 3)).toBe(35);
    });

    it('finds the next available open slot sequentially', () => {
        expect(findNextAvailableSlotIndex([])).toBe(0);
        expect(findNextAvailableSlotIndex([0, 1, 2])).toBe(3);
        expect(findNextAvailableSlotIndex([0, 2, 3])).toBe(1);
        expect(findNextAvailableSlotIndex([0, 1, 2, 4], 2)).toBe(3);
    });
});

describe('analyzeBinderResize & computeBinderResizeMoves', () => {
    it('returns unchanged when dimensions do not change', () => {
        const res = analyzeBinderResize([{ id: 'a', slotIndex: 4 }], 3, 3, 3, 3);
        expect(res.kind).toBe('unchanged');
        expect(res.keepPagesRemap).toEqual([]);
    });

    it('Case 1 (Upsize 3x3 -> 4x3): keeps every (page, row, col) intact under keep_pages and leaves unchanged under reflow', () => {
        const entries = [
            { id: 'p0-r0-c0', slotIndex: 0 }, // page 0, row 0, col 0 -> 0
            { id: 'p0-r0-c2', slotIndex: 2 }, // page 0, row 0, col 2 -> 2
            { id: 'p0-r1-c0', slotIndex: 3 }, // page 0, row 1, col 0 -> 4
            { id: 'p0-r2-c2', slotIndex: 8 }, // page 0, row 2, col 2 -> 10
            { id: 'p1-r0-c0', slotIndex: 9 }, // page 1, row 0, col 0 -> 12
            { id: 'p1-r2-c1', slotIndex: 16 } // page 1, row 2, col 1 -> 21
        ];

        const keepPlan = computeBinderResizeMoves(entries, 3, 3, 4, 3, 'keep_pages');
        expect(keepPlan.analysis.kind).toBe('upsize');
        expect(keepPlan.analysis.clippedCount).toBe(0);
        expect(keepPlan.appliedMode).toBe('keep_pages');
        expect(keepPlan.moves).toEqual([
            { id: 'p0-r1-c0', oldSlotIndex: 3, newSlotIndex: 4 },
            { id: 'p0-r2-c2', oldSlotIndex: 8, newSlotIndex: 10 },
            { id: 'p1-r0-c0', oldSlotIndex: 9, newSlotIndex: 12 },
            { id: 'p1-r2-c1', oldSlotIndex: 16, newSlotIndex: 21 }
        ]);

        // Reflow leaves all slotIndex values untouched
        const reflowPlan = computeBinderResizeMoves(entries, 3, 3, 4, 3, 'reflow');
        expect(reflowPlan.appliedMode).toBe('reflow');
        expect(reflowPlan.moves).toEqual([]);
    });

    it('Case 2 (Downsize 4x3 -> 3x3 with NO clipped cards): remaps silently keeping pages intact', () => {
        const entries = [
            { id: 'p0-r0-c2', slotIndex: 2 }, // page 0, row 0, col 2 -> 2
            { id: 'p0-r1-c0', slotIndex: 4 }, // page 0, row 1, col 0 -> 3
            { id: 'p1-r0-c0', slotIndex: 12 }, // page 1, row 0, col 0 -> 9
            { id: 'p1-r2-c2', slotIndex: 22 } // page 1, row 2, col 2 -> 17
        ];

        const plan = computeBinderResizeMoves(entries, 4, 3, 3, 3);
        expect(plan.analysis.kind).toBe('downsize_lossless');
        expect(plan.analysis.clippedCount).toBe(0);
        expect(plan.appliedMode).toBe('keep_pages');
        expect(plan.moves).toEqual([
            { id: 'p0-r1-c0', oldSlotIndex: 4, newSlotIndex: 3 },
            { id: 'p1-r0-c0', oldSlotIndex: 12, newSlotIndex: 9 },
            { id: 'p1-r2-c2', oldSlotIndex: 22, newSlotIndex: 17 }
        ]);
    });

    it('Case 3 (Downsize 3x3 -> 2x2 WITH clipped cards): detects clipped entries, rejects keep_pages, supports reflow & compact', () => {
        const entries = [
            { id: 'ok-p0', slotIndex: 0 }, // (0, 0, 0) ok
            { id: 'clipped-col', slotIndex: 2 }, // (0, 0, 2) col >= 2
            { id: 'clipped-row', slotIndex: 6 }, // (0, 2, 0) row >= 2
            { id: 'ok-p1', slotIndex: 9 } // (1, 0, 0) ok
        ];

        const analysis = analyzeBinderResize(entries, 3, 3, 2, 2);
        expect(analysis.kind).toBe('downsize_clipped');
        expect(analysis.clippedEntryIds).toEqual(['clipped-col', 'clipped-row']);

        expect(() => computeBinderResizeMoves(entries, 3, 3, 2, 2, 'keep_pages')).toThrow(
            /Cannot keep pages intact/
        );

        const reflowPlan = computeBinderResizeMoves(entries, 3, 3, 2, 2, 'reflow');
        expect(reflowPlan.appliedMode).toBe('reflow');
        expect(reflowPlan.moves).toEqual([]);

        const compactPlan = computeBinderResizeMoves(entries, 3, 3, 2, 2, 'compact');
        expect(compactPlan.appliedMode).toBe('compact');
        expect(compactPlan.moves).toEqual([
            { id: 'clipped-col', oldSlotIndex: 2, newSlotIndex: 1 },
            { id: 'clipped-row', oldSlotIndex: 6, newSlotIndex: 2 },
            { id: 'ok-p1', oldSlotIndex: 9, newSlotIndex: 3 }
        ]);
    });
});

describe('binder slug helpers', () => {
    it('normalizes accents, symbols, and reserves profile route slugs', () => {
        expect(slugifyBinderName('Pokémon 151 Master Set!')).toBe('pokemon-151-master-set');
        expect(slugifyBinderName('Wishlist')).toBe('wishlist-binder');
        expect(slugifyBinderName('Trade')).toBe('trade-binder');
        expect(slugifyBinderName('Following')).toBe('following-binder');
        expect(slugifyBinderName('Activity')).toBe('activity-binder');
        expect(slugifyBinderName('   !!!   ')).toBe('binder');
    });

    it('validates custom slugs and resolves unique suffixes', () => {
        expect(isValidCustomSlug('trade-binder')).toBe(true);
        expect(isValidCustomSlug('wishlist')).toBe(false);
        expect(isValidCustomSlug('trade')).toBe(false);
        expect(isValidCustomSlug('portfolio')).toBe(false);
        expect(isValidCustomSlug('following')).toBe(false);
        expect(isValidCustomSlug('followers')).toBe(false);
        expect(isValidCustomSlug('activity')).toBe(false);
        expect(isValidCustomSlug('Invalid_Slug')).toBe(false);

        expect(resolveUniqueBinderSlug('Trade Binder', [])).toBe('trade-binder');
        expect(resolveUniqueBinderSlug('Trade Binder', ['trade-binder'])).toBe('trade-binder-2');
        expect(resolveUniqueBinderSlug('Trade Binder', ['trade-binder', 'trade-binder-2'])).toBe(
            'trade-binder-3'
        );
    });
});

describe('normalizeDesiredGrading', () => {
    it('accepts optional/any variant, raw, any-graded, company-only graded, and specific graded scales', () => {
        expect(normalizeDesiredGrading({})).toEqual({
            ok: true,
            value: {
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null
            }
        });

        expect(
            normalizeDesiredGrading({
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.graded
            })
        ).toEqual({
            ok: true,
            value: {
                desiredVariant: CardVariant.Holo,
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: null,
                desiredGrade: null
            }
        });

        expect(
            normalizeDesiredGrading({
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.PSA
            })
        ).toEqual({
            ok: true,
            value: {
                desiredVariant: null,
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.PSA,
                desiredGrade: null
            }
        });

        expect(
            normalizeDesiredGrading({
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.BGS,
                desiredGrade: '10-BL'
            })
        ).toEqual({
            ok: true,
            value: {
                desiredVariant: null,
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.BGS,
                desiredGrade: '10-BL'
            }
        });
    });

    it('rejects grading fields on raw/unspecified conditions and invalid per-grader grades', () => {
        expect(
            normalizeDesiredGrading({
                desiredCondition: CardCondition.nearMint,
                desiredGradingCompany: GradingCompany.PSA
            }).ok
        ).toBe(false);

        expect(
            normalizeDesiredGrading({
                desiredCondition: CardCondition.graded,
                desiredGrade: '10'
            }).ok
        ).toBe(false);

        // PSA has no 9.5 or 10-BL
        expect(
            normalizeDesiredGrading({
                desiredCondition: CardCondition.graded,
                desiredGradingCompany: GradingCompany.PSA,
                desiredGrade: '9.5'
            }).ok
        ).toBe(false);
    });
});
