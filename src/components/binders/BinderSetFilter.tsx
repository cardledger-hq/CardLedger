'use client';

import { useId, useMemo, useState } from 'react';
import uFuzzy from '@leeoniya/ufuzzy';
import { Check, ChevronsUpDown, Layers, Search, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/src/components/ui/popover';
import { Input } from '@/src/components/ui/input';
import { cn } from '@/src/lib/utils';

const setUfOptions: uFuzzy.Options = {
    intraMode: 1,
    intraChars: '[a-z0-9]',
    sort: (info, haystack) => {
        const { idx, start } = info;
        const order = new Array<number>(idx.length);
        for (let i = 0; i < idx.length; i++) order[i] = i;
        order.sort((a, b) => {
            if (start[a] !== start[b]) {
                return start[a] - start[b];
            }
            return haystack[idx[a]].length - haystack[idx[b]].length;
        });
        return order;
    }
};

const setUfInstance = new uFuzzy(setUfOptions);

export interface BinderSetOption {
    id: string;
    name: string;
    releaseDate?: string;
}

export interface BinderSetFilterProps {
    sets: readonly BinderSetOption[];
    value: string;
    onChange: (setId: string) => void;
    /** Optional subset of set IDs to display (e.g. sets currently owned in Collection). */
    allowedSetIds?: ReadonlySet<string>;
    ariaLabel?: string;
    placeholder?: string;
    className?: string;
}

export function BinderSetFilter({
    sets,
    value,
    onChange,
    allowedSetIds,
    ariaLabel = 'Filter by set',
    placeholder = 'All sets',
    className
}: BinderSetFilterProps) {
    const listboxId = useId();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const availableSets = useMemo(() => {
        const list = allowedSetIds ? sets.filter((s) => allowedSetIds.has(s.id)) : [...sets];
        return list.sort((a, b) => {
            const dateA = a.releaseDate ?? '';
            const dateB = b.releaseDate ?? '';
            if (dateA !== dateB) return dateB.localeCompare(dateA);
            return a.name.localeCompare(b.name);
        });
    }, [sets, allowedSetIds]);

    const setHaystack = useMemo(
        () => availableSets.map((s) => `${s.name} ${s.id}`),
        [availableSets]
    );

    const filteredSets = useMemo(() => {
        const q = search.trim();
        if (!q) return availableSets;

        const [idxs, info, order] = setUfInstance.search(setHaystack, q);
        if (order && info) {
            const matched: BinderSetOption[] = [];
            for (let i = 0; i < order.length; i++) {
                const option = availableSets[info.idx[order[i]]];
                if (option) matched.push(option);
            }
            return matched;
        }
        if (idxs) {
            const matched: BinderSetOption[] = [];
            for (let i = 0; i < idxs.length; i++) {
                const option = availableSets[idxs[i]];
                if (option) matched.push(option);
            }
            return matched;
        }
        return [];
    }, [availableSets, setHaystack, search]);

    const selectedSet = useMemo(
        () => (value === 'ALL' ? null : (availableSets.find((s) => s.id === value) ?? null)),
        [availableSets, value]
    );

    const handleOpenChange = (nextOpen: boolean) => {
        setOpen(nextOpen);
        if (!nextOpen) {
            setSearch('');
        }
    };

    return (
        <div className={cn('relative flex min-w-0 items-center', className)}>
            <Popover modal open={open} onOpenChange={handleOpenChange}>
                <PopoverTrigger asChild>
                    <button
                        type='button'
                        role='combobox'
                        aria-controls={listboxId}
                        aria-expanded={open}
                        aria-label={ariaLabel}
                        className={cn(
                            'flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            selectedSet ? 'pr-7 text-foreground' : 'text-muted-foreground'
                        )}
                    >
                        <span className='flex min-w-0 items-center gap-1.5 truncate'>
                            <Layers className='h-3.5 w-3.5 shrink-0 opacity-70' aria-hidden='true' />
                            <span className='truncate'>
                                {selectedSet ? selectedSet.name : placeholder}
                            </span>
                        </span>
                        {!selectedSet && (
                            <ChevronsUpDown
                                className='h-3.5 w-3.5 shrink-0 opacity-50'
                                aria-hidden='true'
                            />
                        )}
                    </button>
                </PopoverTrigger>

                <PopoverContent
                    align='start'
                    className='w-[var(--radix-popover-trigger-width)] min-w-[230px] p-1.5'
                >
                    <div className='relative mb-1.5'>
                        <Search
                            className='pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
                            aria-hidden='true'
                        />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder='Search sets…'
                            aria-label='Search sets'
                            className='h-7 bg-background pl-7 text-xs'
                            autoFocus
                        />
                    </div>

                    <div
                        id={listboxId}
                        role='listbox'
                        aria-label='Sets'
                        onWheel={(e) => e.stopPropagation()}
                        className='max-h-56 overflow-y-auto overscroll-contain touch-pan-y'
                    >
                        {!search.trim() && (
                            <button
                                type='button'
                                role='option'
                                aria-selected={value === 'ALL'}
                                onClick={() => {
                                    onChange('ALL');
                                    handleOpenChange(false);
                                }}
                                className={cn(
                                    'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground',
                                    value === 'ALL' && 'bg-accent/60 font-medium text-foreground'
                                )}
                            >
                                <span>{placeholder}</span>
                                {value === 'ALL' && (
                                    <Check className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                                )}
                            </button>
                        )}

                        {filteredSets.length === 0 ? (
                            <p className='px-2 py-4 text-center text-xs text-muted-foreground'>
                                No matching sets.
                            </p>
                        ) : (
                            filteredSets.map((setOption) => {
                                const isSelected = value === setOption.id;
                                return (
                                    <button
                                        key={setOption.id}
                                        type='button'
                                        role='option'
                                        aria-selected={isSelected}
                                        onClick={() => {
                                            onChange(setOption.id);
                                            handleOpenChange(false);
                                        }}
                                        className={cn(
                                            'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground',
                                            isSelected &&
                                                'bg-accent/60 font-medium text-foreground'
                                        )}
                                    >
                                        <span className='min-w-0 truncate'>{setOption.name}</span>
                                        <span className='flex shrink-0 items-center gap-1 text-[10px] uppercase text-muted-foreground'>
                                            <span>{setOption.id}</span>
                                            {isSelected && (
                                                <Check
                                                    className='h-3.5 w-3.5 text-foreground'
                                                    aria-hidden='true'
                                                />
                                            )}
                                        </span>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </PopoverContent>
            </Popover>

            {selectedSet && (
                <button
                    type='button'
                    aria-label='Clear set filter'
                    onClick={(e) => {
                        e.stopPropagation();
                        onChange('ALL');
                    }}
                    className='absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                >
                    <X className='h-3 w-3' aria-hidden='true' />
                </button>
            )}
        </div>
    );
}
