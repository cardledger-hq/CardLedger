'use client';

import { useState } from 'react';
import { Input } from '@/src/components/ui/input';
import { Button } from '@/src/components/ui/button';
import { Pencil, Check, X } from 'lucide-react';
import { toast } from 'sonner';

/**
 * Shared inline edit/save/cancel text widget (trade notes and future free-text
 * fields). Empty input normalizes to `null` ("cleared").
 */
export interface EditableTextFieldProps {
    value: string | null;
    /** Persists the trimmed text; `null` means "cleared". Throw to keep the editor open. */
    onSave: (text: string | null) => Promise<void>;
    placeholder?: string;
    /** Idle label when `value` is empty (e.g. 'Add note'). */
    emptyLabel?: string;
    maxLength?: number;
    /** aria-label for the edit input (e.g. 'Trade note'). */
    inputAriaLabel?: string;
    /** aria-label for the display button (e.g. 'Edit trade note'). */
    editAriaLabel?: string;
    saveAriaLabel?: string;
    cancelAriaLabel?: string;
    /** Toast after saving a non-empty value. */
    savedMessage: string;
    /** Toast after clearing to null (defaults to `savedMessage`). */
    clearedMessage?: string;
    /** Display button cap (e.g. 'max-w-[220px]'). */
    displayClassName?: string;
    /** Edit input width (e.g. 'w-44'). */
    inputClassName?: string;
}

export function EditableTextField({
    value,
    onSave,
    placeholder,
    emptyLabel,
    maxLength,
    inputAriaLabel,
    editAriaLabel,
    saveAriaLabel,
    cancelAriaLabel,
    savedMessage,
    clearedMessage,
    displayClassName = 'max-w-[220px]',
    inputClassName = 'w-44'
}: EditableTextFieldProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState('');

    const startEditing = () => {
        setEditValue(value ?? '');
        setIsEditing(true);
    };

    const onSaveValue = async () => {
        const trimmed = editValue.trim();
        const normalized = trimmed.length > 0 ? trimmed : null;
        if (normalized === (value ?? null)) {
            setIsEditing(false);
            return;
        }

        try {
            await onSave(normalized);
            toast.success(normalized ? savedMessage : (clearedMessage ?? savedMessage));
            setIsEditing(false);
        } catch {
            // Store handles rollback + toast
        }
    };

    if (isEditing) {
        return (
            <div className='inline-flex items-center gap-1.5'>
                <Input
                    autoFocus
                    type='text'
                    maxLength={maxLength}
                    placeholder={placeholder}
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') void onSaveValue();
                        if (e.key === 'Escape') setIsEditing(false);
                    }}
                    aria-label={inputAriaLabel}
                    className={`h-7 border-border bg-card text-xs ${inputClassName}`}
                />
                <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    className='h-7 w-7 text-green-500 hover:bg-green-500/10 hover:text-green-600'
                    onClick={() => void onSaveValue()}
                    aria-label={saveAriaLabel}
                >
                    <Check className='h-3.5 w-3.5' />
                </Button>
                <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='h-7 w-7 text-muted-foreground'
                    onClick={() => setIsEditing(false)}
                    aria-label={cancelAriaLabel}
                >
                    <X className='h-3.5 w-3.5' />
                </Button>
            </div>
        );
    }

    return (
        <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={startEditing}
            aria-label={editAriaLabel}
            className={`group h-7 gap-1.5 px-1.5 text-xs font-normal ${displayClassName}`}
        >
            {value ? (
                <span className='truncate font-medium text-foreground'>{value}</span>
            ) : (
                <span className='italic text-muted-foreground'>{emptyLabel}</span>
            )}
            <Pencil className='h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100' />
        </Button>
    );
}
