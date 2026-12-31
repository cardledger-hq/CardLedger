import type { ComponentType } from 'react';

/**
 * Modal wrapper factory: renders `Content` only while `isOpen` and remounts it
 * whenever `getCacheKey(props)` changes, so uncontrolled form state resets when
 * a modal is reused for a different item/seed.
 */
export function withModalRemount<P extends { isOpen: boolean }>(
    Content: ComponentType<P>,
    getCacheKey: (props: P) => string
) {
    return function RemountableModal(props: P) {
        if (!props.isOpen) return null;
        return <Content key={getCacheKey(props)} {...props} />;
    };
}
