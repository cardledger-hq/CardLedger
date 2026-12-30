'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';

interface FadeInViewProps {
    children: ReactNode;
    className?: string;
}

export function FadeInView({ children, className }: FadeInViewProps) {
    const ref = useRef<HTMLDivElement>(null);
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const [hasEntered, setHasEntered] = useState(false);

    useEffect(() => {
        if (prefersReducedMotion) return;

        const el = ref.current;
        if (!el) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setHasEntered(true);
                    observer.unobserve(el);
                }
            },
            { threshold: 0.15 }
        );

        observer.observe(el);
        return () => observer.disconnect();
    }, [prefersReducedMotion]);

    const isVisible = prefersReducedMotion || hasEntered;

    return (
        <div
            ref={ref}
            className={className}
            style={{
                opacity: isVisible ? 1 : 0,
                transform: isVisible ? 'translateY(0)' : 'translateY(40px)',
                transition: prefersReducedMotion
                    ? 'none'
                    : 'opacity 0.8s ease-out, transform 0.8s ease-out'
            }}
        >
            {children}
        </div>
    );
}