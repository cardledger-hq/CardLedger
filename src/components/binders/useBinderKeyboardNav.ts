'use client';

import { useEffect, useRef } from 'react';

export interface UseBinderKeyboardNavOptions {
    /** Attach the listener only while page/cover navigation is active. */
    enabled: boolean;
    /** Modal open or drag in progress — suppresses page turns. */
    blocked: boolean;
    /** ArrowLeft handler; call `preventDefault()` when the key is handled. */
    onPrev: (event: KeyboardEvent) => void;
    /** ArrowRight handler; call `preventDefault()` when the key is handled. */
    onNext: (event: KeyboardEvent) => void;
}

/**
 * Accessible ArrowLeft / ArrowRight binder page navigation shared by the
 * binder editor and public viewer. Guards against modifier chords, open
 * dialogs/menus, and editable targets; always cleans up its window listener.
 */
export function useBinderKeyboardNav({
    enabled,
    blocked,
    onPrev,
    onNext
}: UseBinderKeyboardNavOptions): void {
    const handlersRef = useRef({ blocked, onPrev, onNext });
    useEffect(() => {
        handlersRef.current = { blocked, onPrev, onNext };
    });

    useEffect(() => {
        if (!enabled) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            const handlers = handlersRef.current;
            if (handlers.blocked) return;
            if (
                document.querySelector(
                    '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]'
                )
            ) {
                return;
            }
            const target = e.target;
            if (target instanceof HTMLElement) {
                if (
                    target.isContentEditable ||
                    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
                    Boolean(
                        target.closest(
                            'input, textarea, select, [contenteditable="true"], [role="slider"], [role="spinbutton"], [role="combobox"], [role="tab"], [role="tablist"], [role="radiogroup"], [role="radio"], [role="listbox"], [role="menu"], [role="menuitem"], [role="textbox"]'
                        )
                    )
                ) {
                    return;
                }
            }

            if (e.key === 'ArrowLeft') {
                handlers.onPrev(e);
            } else {
                handlers.onNext(e);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [enabled]);
}
