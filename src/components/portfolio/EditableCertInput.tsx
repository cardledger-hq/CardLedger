'use client';

import { useState } from 'react';
import { Input } from '@/src/components/ui/input';
import { Button } from '@/src/components/ui/button';
import { Pencil, Check, X, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { GradingCompany } from '@/prisma/generated/enums';
import { getCertLookupUrl, normalizeCertNumber } from '@/src/shared-types/grading';
import { useCollectionStore } from '@/src/lib/store/collectionStore';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip';

interface EditableCertInputProps {
    id: string;
    gradingCompany: GradingCompany;
    initialCert: string | null;
    onMutated?: () => void;
}

export function EditableCertInput({
    id,
    gradingCompany,
    initialCert,
    onMutated
}: EditableCertInputProps) {
    const updateEntry = useCollectionStore((state) => state.updateEntry);
    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState('');

    const startEditing = () => {
        setEditValue(initialCert ?? '');
        setIsEditing(true);
    };

    const onSave = async () => {
        const normalized = normalizeCertNumber(editValue);
        if (normalized === (initialCert ?? null)) {
            setIsEditing(false);
            return;
        }

        try {
            await updateEntry(id, { certNumber: normalized });
            toast.success(normalized ? 'Cert # updated' : 'Cert # cleared');
            setIsEditing(false);
            onMutated?.();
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
                    maxLength={64}
                    placeholder='e.g. 84729103'
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') onSave();
                        if (e.key === 'Escape') setIsEditing(false);
                    }}
                    aria-label='Slab certification number'
                    className='h-7 w-32 border-border bg-card font-mono text-xs'
                />
                <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    className='h-7 w-7 text-green-500 hover:bg-green-500/10 hover:text-green-600'
                    onClick={onSave}
                    aria-label='Save certification number'
                >
                    <Check className='h-3.5 w-3.5' />
                </Button>
                <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='h-7 w-7 text-muted-foreground'
                    onClick={() => setIsEditing(false)}
                    aria-label='Cancel editing certification number'
                >
                    <X className='h-3.5 w-3.5' />
                </Button>
            </div>
        );
    }

    const certUrl = getCertLookupUrl(gradingCompany, initialCert);

    return (
        <div className='inline-flex h-7 items-center gap-0.5'>
            {initialCert ? (
                <>
                    <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        onClick={startEditing}
                        className='group h-7 gap-1 px-1.5 font-mono text-xs font-medium text-foreground'
                        title='Edit cert number'
                    >
                        <span>{initialCert}</span>
                        <Pencil className='h-3 w-3 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100' />
                    </Button>
                    {certUrl && (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant='ghost'
                                    size='icon'
                                    asChild
                                    className='h-7 w-7 text-muted-foreground hover:text-primary'
                                >
                                    <a
                                        href={certUrl}
                                        target='_blank'
                                        rel='noopener noreferrer'
                                        aria-label={`Verify cert ${initialCert} on ${gradingCompany}`}
                                    >
                                        <ExternalLink className='h-3 w-3' />
                                    </a>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent className='px-2 py-1'>
                                <p className='text-xs'>Verify on {gradingCompany}</p>
                            </TooltipContent>
                        </Tooltip>
                    )}
                </>
            ) : (
                <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    onClick={startEditing}
                    className='group h-7 gap-1.5 px-1.5 text-xs font-normal italic text-muted-foreground hover:text-foreground'
                >
                    <span>Add cert #</span>
                    <Pencil className='h-3 w-3 opacity-60 transition-opacity group-hover:opacity-100' />
                </Button>
            )}
        </div>
    );
}
