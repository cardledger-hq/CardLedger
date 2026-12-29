'use client';

import Image, { ImageProps } from 'next/image';
import { useState, type CSSProperties } from 'react';

export const CARD_PLACEHOLDER_IMAGE = '/images/card-placeholder.avif';

interface ResilientImageProps extends Omit<ImageProps, 'src'> {
    src: string | null | undefined;
}

export function ResilientImage({ src, alt, onError, ...props }: ResilientImageProps) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const normalizedSrc = typeof src === 'string' && src.trim().length > 0 ? src : null;
    const isFallback = !normalizedSrc || failedSrc === normalizedSrc;

    if (isFallback) {
        const {
            fill,
            style,
            className,
            width,
            height,
            draggable,
            loading,
            decoding,
            fetchPriority,
            onLoad,
            id,
            title,
            role,
            'aria-hidden': ariaHidden,
            'aria-label': ariaLabel
        } = props;

        const fallbackStyle: CSSProperties | undefined = fill
            ? {
                  position: 'absolute',
                  height: '100%',
                  width: '100%',
                  inset: 0,
                  color: 'transparent',
                  ...style
              }
            : style;

        return (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
                src={CARD_PLACEHOLDER_IMAGE}
                alt={alt}
                className={className}
                style={fallbackStyle}
                width={fill ? undefined : width}
                height={fill ? undefined : height}
                draggable={draggable}
                loading={loading}
                decoding={decoding}
                fetchPriority={fetchPriority}
                onLoad={onLoad}
                id={id}
                title={title}
                role={role}
                aria-hidden={ariaHidden}
                aria-label={ariaLabel}
            />
        );
    }

    return (
        <Image
            {...props}
            src={normalizedSrc}
            alt={alt}
            onError={(event) => {
                setFailedSrc(normalizedSrc);
                onError?.(event);
            }}
        />
    );
}
