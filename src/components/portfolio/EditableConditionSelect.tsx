'use client';

import { useRef } from 'react';
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectSeparator,
    SelectTrigger,
    SelectValue
} from '@/src/components/ui/select';
import { CardCondition, GradingCompany } from '@/prisma/generated/enums';
import {
    DEFAULT_GRADE,
    GRADER_SCALES,
    GRADING_COMPANIES,
    formatGradeBadge,
    isGradingCompany,
    resolveGradeForCompany
} from '@/src/shared-types/grading';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { toast } from 'sonner';

interface SlabSnapshot {
    condition: typeof CardCondition.graded;
    gradingCompany: GradingCompany;
    grade: string;
    certNumber: string | null;
    customMarketValue: number | null;
}

interface EditableConditionSelectProps {
    id: string;
    condition: CardCondition;
    gradingCompany: GradingCompany | null;
    grade: string | null;
    certNumber: string | null;
    customMarketValue: number | null;
    onMutated?: () => void;
}

const RAW_VALUE = CardCondition.nearMint;

export function EditableConditionSelect({
    id,
    condition,
    gradingCompany,
    grade,
    certNumber,
    customMarketValue,
    onMutated
}: EditableConditionSelectProps) {
    const updateEntry = useCollectionStore((state) => state.updateEntry);
    const clearedSlabRef = useRef<SlabSnapshot | null>(null);

    const isGraded = condition === CardCondition.graded && gradingCompany !== null;
    const primaryValue = isGraded ? gradingCompany : RAW_VALUE;
    const activeGrade = isGraded ? (grade ?? DEFAULT_GRADE) : DEFAULT_GRADE;
    const gradeOptions = isGraded ? GRADER_SCALES[gradingCompany] : [];

    const handlePrimaryChange = async (value: string) => {
        if (value === primaryValue) return;

        try {
            if (value === RAW_VALUE) {
                const previousSlab: SlabSnapshot | null = isGraded
                    ? {
                          condition: CardCondition.graded,
                          gradingCompany,
                          grade: activeGrade,
                          certNumber,
                          customMarketValue
                      }
                    : null;

                await updateEntry(id, {
                    condition: CardCondition.nearMint,
                    gradingCompany: null,
                    grade: null,
                    certNumber: null,
                    customMarketValue: null
                });
                onMutated?.();

                if (previousSlab) {
                    clearedSlabRef.current = previousSlab;
                    const previousLabel = formatGradeBadge(
                        previousSlab.gradingCompany,
                        previousSlab.grade
                    );
                    toast.success('Updated to Raw (NM)', {
                        duration: 6000,
                        action: {
                            label: 'Undo',
                            onClick: () => {
                                clearedSlabRef.current = null;
                                void updateEntry(id, previousSlab)
                                    .then(() => {
                                        onMutated?.();
                                        toast.success(`Restored ${previousLabel}`);
                                    })
                                    .catch(() => {
                                        // Store handles rollback + toast
                                    });
                            }
                        }
                    });
                } else {
                    toast.success('Updated to Raw (NM)');
                }
            } else if (isGradingCompany(value)) {
                const savedSlab = clearedSlabRef.current;
                if (!isGraded && savedSlab && savedSlab.gradingCompany === value) {
                    // User switched Raw -> same grader while modal stayed open: restore cleared slab details
                    await updateEntry(id, savedSlab);
                    clearedSlabRef.current = null;
                    toast.success(
                        `Restored ${formatGradeBadge(savedSlab.gradingCompany, savedSlab.grade)}`
                    );
                } else {
                    const nextGrade = isGraded
                        ? resolveGradeForCompany(value, grade)
                        : DEFAULT_GRADE;
                    await updateEntry(id, {
                        condition: CardCondition.graded,
                        gradingCompany: value,
                        grade: nextGrade
                    });
                    clearedSlabRef.current = null;
                    toast.success(`Updated to ${formatGradeBadge(value, nextGrade)}`);
                }
                onMutated?.();
            }
        } catch {
            // Store already rolls back optimistic state and shows error toast
        }
    };

    const handleGradeChange = async (nextGrade: string) => {
        if (!isGraded || nextGrade === activeGrade) return;

        try {
            await updateEntry(id, {
                condition: CardCondition.graded,
                gradingCompany,
                grade: nextGrade
            });
            clearedSlabRef.current = null;
            toast.success('Grade updated');
            onMutated?.();
        } catch {
            // Store already rolls back optimistic state and shows error toast
        }
    };

    return (
        <div className='flex items-center gap-1.5'>
            <Select value={primaryValue} onValueChange={handlePrimaryChange}>
                <SelectTrigger
                    aria-label='Condition or grading company'
                    className={`border-border bg-card ${isGraded ? 'h-8 w-[76px] px-2' : 'h-8 w-[116px] px-2.5'}`}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectGroup>
                        <SelectItem value={RAW_VALUE}>Raw (NM)</SelectItem>
                    </SelectGroup>
                    <SelectSeparator />
                    <SelectGroup>
                        <SelectLabel>Graded</SelectLabel>
                        {GRADING_COMPANIES.map((company) => (
                            <SelectItem key={company} value={company}>
                                {company}
                            </SelectItem>
                        ))}
                    </SelectGroup>
                </SelectContent>
            </Select>

            {isGraded && (
                <Select value={activeGrade} onValueChange={handleGradeChange}>
                    <SelectTrigger
                        aria-label='Slab grade'
                        className='h-8 min-w-[76px] max-w-[148px] border-border bg-card px-2'
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className='max-h-72'>
                        {gradeOptions.map((option) => (
                            <SelectItem key={option.code} value={option.code}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
        </div>
    );
}
