'use client';

import { Label } from '@/src/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { GradingCompany } from '@/prisma/generated/enums';
import {
    GRADER_SCALES,
    GRADING_COMPANIES,
    RAW_CONDITION_LABEL
} from '@/src/shared-types/grading';

/** Sentinel select value for "unset / any" options in nullable grading forms. */
export const ANY_VALUE = '__ANY__';

/** Shared "Graded" company `<SelectItem>` list (PSA → TAG). */
export function GradingCompanyOptions() {
    return (
        <>
            {GRADING_COMPANIES.map((company) => (
                <SelectItem key={company} value={company}>
                    {company}
                </SelectItem>
            ))}
        </>
    );
}

/**
 * Single grade dropdown driven by `GRADER_SCALES[gradingCompany]`.
 * `allowAny` adds an "Any grade" option and reports `null` for it (wishlist form).
 */
export function GradeSelect({
    gradingCompany,
    grade,
    onGradeChange,
    allowAny = false,
    disabled = false,
    id,
    ariaLabel,
    triggerClassName,
    contentClassName
}: {
    gradingCompany: GradingCompany | null;
    grade: string | null;
    onGradeChange: (grade: string | null) => void;
    allowAny?: boolean;
    disabled?: boolean;
    id?: string;
    ariaLabel?: string;
    triggerClassName?: string;
    contentClassName?: string;
}) {
    return (
        <Select
            disabled={disabled}
            value={grade ?? (allowAny ? ANY_VALUE : undefined)}
            onValueChange={(v) => onGradeChange(allowAny && v === ANY_VALUE ? null : v)}
        >
            <SelectTrigger id={id} aria-label={ariaLabel} className={triggerClassName}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent className={contentClassName}>
                {allowAny && <SelectItem value={ANY_VALUE}>Any grade</SelectItem>}
                {gradingCompany &&
                    GRADER_SCALES[gradingCompany].map((opt) => (
                        <SelectItem key={opt.code} value={opt.code}>
                            {opt.label}
                        </SelectItem>
                    ))}
            </SelectContent>
        </Select>
    );
}

/**
 * Grader + grade select pair used by the add-to-collection and wishlist forms.
 * Change policy (grade fallback vs. clear) stays with the caller via callbacks.
 */
export function GradingSelects({
    gradingCompany,
    onGradingCompanyChange,
    grade,
    onGradeChange,
    allowAny = false,
    labelGrader,
    labelGrade,
    idPrefix,
    className
}: {
    gradingCompany: GradingCompany | null;
    onGradingCompanyChange: (company: GradingCompany | null) => void;
    grade: string | null;
    onGradeChange: (grade: string | null) => void;
    /** Adds "Any grader"/"Any grade" options and reports `null` for them (wishlist form). */
    allowAny?: boolean;
    labelGrader: string;
    labelGrade: string;
    /** Trigger ids become `${idPrefix}-grader` / `${idPrefix}-grade`. */
    idPrefix: string;
    /** Extra classes on the `grid grid-cols-2` container. */
    className?: string;
}) {
    const graderId = `${idPrefix}-grader`;
    const gradeId = `${idPrefix}-grade`;

    return (
        <div className={`grid grid-cols-2 gap-3${className ? ` ${className}` : ''}`}>
            <div className='space-y-1.5'>
                <Label htmlFor={graderId}>{labelGrader}</Label>
                <Select
                    value={gradingCompany ?? (allowAny ? ANY_VALUE : undefined)}
                    onValueChange={(v) =>
                        onGradingCompanyChange(allowAny && v === ANY_VALUE ? null : (v as GradingCompany))
                    }
                >
                    <SelectTrigger id={graderId}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {allowAny && <SelectItem value={ANY_VALUE}>Any grader</SelectItem>}
                        <GradingCompanyOptions />
                    </SelectContent>
                </Select>
            </div>

            <div className='space-y-1.5'>
                <Label htmlFor={gradeId}>{labelGrade}</Label>
                <GradeSelect
                    gradingCompany={gradingCompany}
                    grade={grade}
                    onGradeChange={onGradeChange}
                    allowAny={allowAny}
                    disabled={allowAny && !gradingCompany}
                    id={gradeId}
                />
            </div>
        </div>
    );
}

/**
 * Raw (NM) / Graded segmented toggle.
 */
export function ConditionToggle({
    isGraded,
    onGradedChange
}: {
    isGraded: boolean;
    onGradedChange: (isGraded: boolean) => void;
}) {
    return (
        <div className='space-y-1.5'>
            <Label>Condition</Label>
            <div className='grid grid-cols-2 rounded-md border border-border bg-muted/40 p-0.5'>
                <button
                    type='button'
                    onClick={() => onGradedChange(false)}
                    className={`rounded-sm px-2 py-1.5 text-xs font-medium transition-colors ${
                        !isGraded
                            ? 'bg-card text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                    {RAW_CONDITION_LABEL}
                </button>
                <button
                    type='button'
                    onClick={() => onGradedChange(true)}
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
    );
}
