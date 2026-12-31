'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import {
    DndContext,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    closestCenter,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type DragEndEvent,
    type DragStartEvent
} from '@dnd-kit/core';
import { cn } from '@/src/lib/utils';

interface HighlightDragData {
    type: 'trade-highlight';
    entryId: string;
    label: string;
}

function parseEntryId(value: string | number | undefined): string | null {
    if (typeof value !== 'string') return null;
    return value.startsWith('trade-highlight-') ? value.slice('trade-highlight-'.length) : null;
}

/**
 * Drag-to-swap ordering for the owner's FT/FS Highlights row (capped at
 * MAX_TRADE_HIGHLIGHTS). Mirrors the Showcase row pattern: pointer/touch/keyboard
 * sensors, swap semantics, and live-region announcements for screen readers.
 */
export function TradeHighlightReorder({
    enabled = false,
    onSwap,
    children
}: {
    enabled?: boolean;
    onSwap: (entryId: string, otherEntryId: string) => void;
    children: React.ReactNode;
}) {
    const [activeLabel, setActiveLabel] = useState<string | null>(null);
    const labelsRef = useRef(new Map<string, string>());

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
        useSensor(KeyboardSensor)
    );

    const registerLabel = useMemo(
        () => (entryId: string, label: string) => {
            labelsRef.current.set(entryId, label);
        },
        []
    );
    const labelFor = (id: string | number | undefined): string => {
        const entryId = parseEntryId(id);
        return (entryId && labelsRef.current.get(entryId)) || 'card';
    };

    const handleDragStart = (event: DragStartEvent) => {
        setActiveLabel(labelFor(event.active.id));
    };

    const handleDragEnd = (event: DragEndEvent) => {
        setActiveLabel(null);
        const fromId = parseEntryId(event.active.id);
        const toId = parseEntryId(event.over?.id);
        if (!fromId || !toId || fromId === toId) return;
        onSwap(fromId, toId);
    };

    if (!enabled) {
        return <>{children}</>;
    }

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveLabel(null)}
            accessibility={{
                screenReaderInstructions: {
                    draggable:
                        'Press Space to pick up this highlighted listing, use Left and Right arrow keys to pick a target position, Space again to drop, or Escape to cancel.'
                },
                announcements: {
                    onDragStart({ active }) {
                        return `Picked up ${labelFor(active.id)}.`;
                    },
                    onDragOver({ active, over }) {
                        const target = labelFor(over?.id);
                        if (!parseEntryId(over?.id))
                            return `${labelFor(active.id)} is not over a listing.`;
                        return `${labelFor(active.id)} is over ${target}.`;
                    },
                    onDragEnd({ active, over }) {
                        const target = labelFor(over?.id);
                        if (!parseEntryId(over?.id))
                            return `Stopped dragging ${labelFor(active.id)}.`;
                        return `Swapped ${labelFor(active.id)} with ${target}.`;
                    },
                    onDragCancel({ active }) {
                        return `Cancelled moving ${labelFor(active.id)}.`;
                    }
                }
            }}
        >
            <span className='sr-only' role='status' aria-live='polite'>
                {activeLabel ? `Dragging ${activeLabel}` : ''}
            </span>
            <HighlightLabelContext.Provider value={registerLabel}>
                {children}
            </HighlightLabelContext.Provider>
        </DndContext>
    );
}

const HighlightLabelContext = createContext<((entryId: string, label: string) => void) | null>(
    null
);

/** Wraps one Highlights row: droppable target plus a keyboard-accessible drag grip. */
export function HighlightReorderRow({
    entryId,
    label,
    disabled = false,
    className,
    children
}: {
    entryId: string;
    label: string;
    disabled?: boolean;
    className?: string;
    children: React.ReactNode;
}) {
    const registerLabel = useContext(HighlightLabelContext);
    useEffect(() => {
        registerLabel?.(entryId, label);
    }, [registerLabel, entryId, label]);

    const { setNodeRef: setDropRef, isOver } = useDroppable({
        id: `trade-highlight-${entryId}`,
        data: { entryId, label }
    });
    const {
        setNodeRef: setDragRef,
        listeners,
        attributes,
        isDragging
    } = useDraggable({
        id: `trade-highlight-${entryId}`,
        data: { type: 'trade-highlight', entryId, label } satisfies HighlightDragData,
        disabled
    });

    // Both sides of a pending swap dim together so it's obvious the two cards
    // will trade places when the pointer is released.
    const isSwapTarget = isOver && !isDragging;
    const dimmed = isDragging || isSwapTarget;

    return (
        <div
            ref={setDropRef}
            className={cn(
                'relative flex items-stretch gap-1.5',
                isSwapTarget && 'rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-card',
                className
            )}
        >
            {!disabled && (
                <button
                    ref={setDragRef}
                    {...listeners}
                    {...attributes}
                    type='button'
                    aria-label={`Reorder ${label}. Drag or press Space to move it in the Highlights row.`}
                    className={`flex w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        dimmed ? 'opacity-50 grayscale-[0.35]' : ''
                    } ${isSwapTarget ? 'text-primary' : ''}`}
                >
                    <GripVertical className='h-4 w-4' aria-hidden='true' />
                </button>
            )}
            <div
                className={`min-w-0 flex-1 transition-opacity ${
                    dimmed ? 'opacity-50 grayscale-[0.35]' : ''
                }`}
            >
                {children}
            </div>
        </div>
    );
}
