/* eslint-disable @next/next/no-img-element */
import 'server-only';

import type { ReactElement } from 'react';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { resolveBinderColorHex } from '@/src/shared-types/binderView';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from './ogHash';

async function renderElementToJpeg(element: ReactElement): Promise<Buffer> {
    const response = new ImageResponse(element, {
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT
    });
    const pngBuffer = Buffer.from(await response.arrayBuffer());
    return sharp(pngBuffer)
        .jpeg({
            quality: 88,
            mozjpeg: true,
            chromaSubsampling: '4:2:0'
        })
        .toBuffer();
}

function truncateText(text: string, maxChars: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= maxChars) return clean;
    return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function getInitials(name: string | null | undefined, username: string): string {
    const source = (name || username || 'C').trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
}

function AvatarBubble({
    dataUri,
    initials,
    size
}: {
    dataUri: string | null;
    initials: string;
    size: number;
}) {
    if (dataUri) {
        return (
            <img
                src={dataUri}
                alt=''
                width={size}
                height={size}
                style={{
                    width: size,
                    height: size,
                    borderRadius: '9999px',
                    objectFit: 'cover',
                    border: '2px solid rgba(255,255,255,0.18)'
                }}
            />
        );
    }

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: size,
                height: size,
                borderRadius: '9999px',
                background: 'linear-gradient(135deg, #27272a 0%, #3f3f46 100%)',
                border: '2px solid rgba(255,255,255,0.16)',
                color: '#f4f4f5',
                fontSize: Math.round(size * 0.38),
                fontWeight: 700
            }}
        >
            {initials}
        </div>
    );
}

function BrandFooter() {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                marginTop: 'auto'
            }}
        >
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '28px',
                    height: '28px',
                    borderRadius: '7px',
                    background: '#f4f4f5',
                    color: '#09090b',
                    fontSize: '15px',
                    fontWeight: 700
                }}
            >
                CL
            </div>
            <span
                style={{
                    fontSize: '20px',
                    color: '#a1a1aa',
                    letterSpacing: '-0.01em'
                }}
            >
                cardledger.io
            </span>
        </div>
    );
}

function StatPill({
    label,
    accent
}: {
    label: string;
    accent?: { bg: string; border: string; color: string };
}) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px 16px',
                borderRadius: '9999px',
                background: accent?.bg ?? 'rgba(255,255,255,0.06)',
                border: `1px solid ${accent?.border ?? 'rgba(255,255,255,0.14)'}`,
                color: accent?.color ?? '#e4e4e7',
                fontSize: '18px'
            }}
        >
            {label}
        </div>
    );
}

function CardMosaicPanel({
    cards,
    emptyLabel
}: {
    cards: ReadonlyArray<{ dataUri: string | null; isChase?: boolean }>;
    emptyLabel: string;
}) {
    const filled = cards.filter((c) => Boolean(c.dataUri)).slice(0, 4);

    if (filled.length === 0) {
        return (
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '440px',
                    height: '510px',
                    borderRadius: '20px',
                    border: '2px dashed rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.02)',
                    color: '#71717a',
                    fontSize: '22px'
                }}
            >
                {emptyLabel}
            </div>
        );
    }

    return (
        <div
            style={{
                display: 'flex',
                flexWrap: 'wrap',
                width: '408px',
                gap: '16px',
                alignItems: 'center',
                justifyContent: 'center'
            }}
        >
            {Array.from({ length: 4 }).map((_, idx) => {
                const card = cards[idx];
                if (!card?.dataUri) {
                    return (
                        <div
                            key={idx}
                            style={{
                                display: 'flex',
                                width: '192px',
                                height: '268px',
                                borderRadius: '12px',
                                border: '2px dashed rgba(255,255,255,0.12)',
                                background: 'rgba(255,255,255,0.02)'
                            }}
                        />
                    );
                }

                return (
                    <div
                        key={idx}
                        style={{
                            display: 'flex',
                            width: '192px',
                            height: '268px',
                            borderRadius: '12px',
                            overflow: 'hidden',
                            border: card.isChase
                                ? '2px dashed rgba(161,161,170,0.65)'
                                : '1px solid rgba(255,255,255,0.18)',
                            boxShadow: '0 14px 32px rgba(0,0,0,0.5)',
                            opacity: card.isChase ? 0.72 : 1
                        }}
                    >
                        <img
                            src={card.dataUri}
                            alt=''
                            width={192}
                            height={268}
                            style={{
                                width: '192px',
                                height: '268px',
                                objectFit: 'cover'
                            }}
                        />
                    </div>
                );
            })}
        </div>
    );
}

export interface BinderOgRenderInput {
    name: string;
    description: string | null;
    displayUsername: string;
    ownerName: string | null;
    avatarDataUri: string | null;
    color: string | null;
    cols: number;
    rows: number;
    ownedCount: number;
    chaseCount: number;
    completionPercent: number | null;
    coverDataUri: string | null;
    previewCards: ReadonlyArray<{ dataUri: string | null; isChase: boolean }>;
}

export async function renderBinderOgJpeg(input: BinderOgRenderInput): Promise<Buffer> {
    const spineHex = resolveBinderColorHex(input.color);
    const totalSlots = input.ownedCount + input.chaseCount;
    const title = truncateText(input.name, 44);
    const desc = input.description ? truncateText(input.description, 88) : null;
    const initials = getInitials(input.ownerName, input.displayUsername);

    return renderElementToJpeg(
        <div
            style={{
                display: 'flex',
                width: '1200px',
                height: '630px',
                background: 'linear-gradient(135deg, #09090b 0%, #141419 55%, #18181f 100%)',
                color: '#fafafa',
                position: 'relative',
                overflow: 'hidden'
            }}
        >
            {/* Colored vinyl binder spine accent */}
            <div
                style={{
                    display: 'flex',
                    width: '18px',
                    height: '630px',
                    background: spineHex,
                    flexShrink: 0
                }}
            />

            {/* Main horizontal layout */}
            <div
                style={{
                    display: 'flex',
                    flex: 1,
                    padding: '46px 52px',
                    gap: '44px',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}
            >
                {/* Left metadata column */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        width: '610px',
                        height: '538px'
                    }}
                >
                    {/* Header tag row */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '6px 14px',
                                borderRadius: '9999px',
                                background: 'rgba(255,255,255,0.08)',
                                border: '1px solid rgba(255,255,255,0.16)',
                                fontSize: '16px',
                                color: '#e4e4e7',
                                letterSpacing: '0.06em'
                            }}
                        >
                            <div
                                style={{
                                    width: '10px',
                                    height: '10px',
                                    borderRadius: '9999px',
                                    background: spineHex
                                }}
                            />
                            BINDER
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                padding: '6px 14px',
                                borderRadius: '9999px',
                                background: 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(255,255,255,0.12)',
                                fontSize: '16px',
                                color: '#a1a1aa'
                            }}
                        >
                            {input.cols}×{input.rows} spread
                        </div>
                    </div>

                    {/* Title */}
                    <div
                        style={{
                            display: 'flex',
                            marginTop: '24px',
                            fontSize: title.length > 26 ? '48px' : '56px',
                            lineHeight: 1.12,
                            color: '#ffffff',
                            letterSpacing: '-0.025em'
                        }}
                    >
                        {title}
                    </div>

                    {desc && (
                        <div
                            style={{
                                display: 'flex',
                                marginTop: '14px',
                                fontSize: '21px',
                                lineHeight: 1.38,
                                color: '#a1a1aa'
                            }}
                        >
                            {desc}
                        </div>
                    )}

                    {/* Creator attribution */}
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '14px',
                            marginTop: '28px'
                        }}
                    >
                        <AvatarBubble dataUri={input.avatarDataUri} initials={initials} size={46} />
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: '22px', color: '#f4f4f5' }}>
                                by @{input.displayUsername}
                            </span>
                        </div>
                    </div>

                    {/* Stats strip */}
                    <div
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '10px',
                            marginTop: '28px'
                        }}
                    >
                        <StatPill
                            label={`${totalSlots} ${totalSlots === 1 ? 'card' : 'cards'}`}
                        />
                        {input.chaseCount > 0 && (
                            <StatPill
                                label={
                                    input.completionPercent !== null
                                        ? `${input.completionPercent}% complete`
                                        : `${input.chaseCount} chase`
                                }
                                accent={{
                                    bg: 'rgba(16,185,129,0.14)',
                                    border: 'rgba(16,185,129,0.35)',
                                    color: '#6ee7b7'
                                }}
                            />
                        )}
                    </div>

                    <BrandFooter />
                </div>

                {/* Right visual panel */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '440px',
                        height: '538px'
                    }}
                >
                    {input.coverDataUri ? (
                        <div
                            style={{
                                display: 'flex',
                                width: '356px',
                                height: '496px',
                                borderRadius: '18px',
                                overflow: 'hidden',
                                border: '1px solid rgba(255,255,255,0.18)',
                                boxShadow: '0 22px 50px rgba(0,0,0,0.65)',
                                background: '#18181b'
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    width: '12px',
                                    height: '496px',
                                    background: spineHex,
                                    flexShrink: 0
                                }}
                            />
                            <img
                                src={input.coverDataUri}
                                alt=''
                                width={344}
                                height={496}
                                style={{
                                    width: '344px',
                                    height: '496px',
                                    objectFit: 'cover'
                                }}
                            />
                        </div>
                    ) : (
                        <CardMosaicPanel
                            cards={input.previewCards}
                            emptyLabel='Empty Binder'
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

export interface ProfileOgRenderInput {
    displayUsername: string;
    name: string | null;
    bio: string | null;
    avatarDataUri: string | null;
    publicBinderCount: number;
    tradeItemCount: number | null;
    wishlistItemCount: number | null;
    previewCards: ReadonlyArray<{ dataUri: string | null; isChase?: boolean }>;
}

export async function renderProfileOgJpeg(input: ProfileOgRenderInput): Promise<Buffer> {
    const headline = truncateText(input.name || `@${input.displayUsername}`, 32);
    const bio = input.bio ? truncateText(input.bio, 115) : null;
    const initials = getInitials(input.name, input.displayUsername);

    return renderElementToJpeg(
        <div
            style={{
                display: 'flex',
                width: '1200px',
                height: '630px',
                background: 'linear-gradient(135deg, #09090b 0%, #13131a 55%, #181822 100%)',
                color: '#fafafa',
                padding: '48px 56px',
                gap: '44px',
                alignItems: 'center',
                justifyContent: 'space-between'
            }}
        >
            {/* Left identity column */}
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    width: '600px',
                    height: '534px'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <AvatarBubble dataUri={input.avatarDataUri} initials={initials} size={92} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span
                            style={{
                                fontSize: headline.length > 20 ? '40px' : '48px',
                                lineHeight: 1.1,
                                color: '#ffffff',
                                letterSpacing: '-0.02em'
                            }}
                        >
                            {headline}
                        </span>
                        <span style={{ fontSize: '24px', color: '#a1a1aa' }}>
                            @{input.displayUsername}
                        </span>
                    </div>
                </div>

                {bio && (
                    <div
                        style={{
                            display: 'flex',
                            marginTop: '28px',
                            fontSize: '22px',
                            lineHeight: 1.42,
                            color: '#d4d4d8'
                        }}
                    >
                        {bio}
                    </div>
                )}

                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        marginTop: '30px'
                    }}
                >
                    <StatPill
                        label={`${input.publicBinderCount} ${input.publicBinderCount === 1 ? 'Binder' : 'Binders'}`}
                    />
                    {input.tradeItemCount !== null && input.tradeItemCount > 0 && (
                        <StatPill
                            label={`${input.tradeItemCount} For Trade / Sale`}
                            accent={{
                                bg: 'rgba(14,165,233,0.14)',
                                border: 'rgba(14,165,233,0.35)',
                                color: '#7dd3fc'
                            }}
                        />
                    )}
                    {input.wishlistItemCount !== null && input.wishlistItemCount > 0 && (
                        <StatPill
                            label={`${input.wishlistItemCount} Wishlist`}
                            accent={{
                                bg: 'rgba(139,92,246,0.14)',
                                border: 'rgba(139,92,246,0.35)',
                                color: '#c4b5fd'
                            }}
                        />
                    )}
                </div>

                <BrandFooter />
            </div>

            {/* Right spotlight / binder card showcase */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '440px',
                    height: '534px'
                }}
            >
                <CardMosaicPanel
                    cards={input.previewCards}
                    emptyLabel='Collector Profile'
                />
            </div>
        </div>
    );
}

export interface WishlistOgRenderInput {
    displayUsername: string;
    name: string | null;
    avatarDataUri: string | null;
    totalCount: number;
    wtbCount: number;
    wttCount: number;
    previewCards: ReadonlyArray<{ dataUri: string | null }>;
}

export async function renderWishlistOgJpeg(input: WishlistOgRenderInput): Promise<Buffer> {
    const initials = getInitials(input.name, input.displayUsername);

    return renderElementToJpeg(
        <div
            style={{
                display: 'flex',
                width: '1200px',
                height: '630px',
                background: 'linear-gradient(135deg, #09090b 0%, #12151c 55%, #161822 100%)',
                color: '#fafafa',
                padding: '48px 56px',
                gap: '44px',
                alignItems: 'center',
                justifyContent: 'space-between'
            }}
        >
            {/* Left column */}
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    width: '600px',
                    height: '534px'
                }}
            >
                <div style={{ display: 'flex' }}>
                    <StatPill
                        label='WISHLIST'
                        accent={{
                            bg: 'rgba(139,92,246,0.16)',
                            border: 'rgba(139,92,246,0.4)',
                            color: '#c4b5fd'
                        }}
                    />
                </div>

                <div
                    style={{
                        display: 'flex',
                        marginTop: '24px',
                        fontSize: '52px',
                        lineHeight: 1.12,
                        color: '#ffffff',
                        letterSpacing: '-0.025em'
                    }}
                >
                    {truncateText(`@${input.displayUsername}'s Wishlist`, 36)}
                </div>

                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                        marginTop: '26px'
                    }}
                >
                    <AvatarBubble dataUri={input.avatarDataUri} initials={initials} size={48} />
                    <span style={{ fontSize: '22px', color: '#d4d4d8' }}>
                        {input.name ? truncateText(input.name, 30) : `@${input.displayUsername}`}
                    </span>
                </div>

                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        marginTop: '30px'
                    }}
                >
                    <StatPill
                        label={`${input.totalCount} ${input.totalCount === 1 ? 'Card' : 'Cards'}`}
                    />
                    {input.wtbCount > 0 && (
                        <StatPill
                            label={`${input.wtbCount} WTB`}
                            accent={{
                                bg: 'rgba(16,185,129,0.14)',
                                border: 'rgba(16,185,129,0.35)',
                                color: '#6ee7b7'
                            }}
                        />
                    )}
                    {input.wttCount > 0 && (
                        <StatPill
                            label={`${input.wttCount} WTT`}
                            accent={{
                                bg: 'rgba(14,165,233,0.14)',
                                border: 'rgba(14,165,233,0.35)',
                                color: '#7dd3fc'
                            }}
                        />
                    )}
                </div>

                <BrandFooter />
            </div>

            {/* Right 4-card wishlist grid */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '440px',
                    height: '534px'
                }}
            >
                <CardMosaicPanel
                    cards={input.previewCards}
                    emptyLabel='Wishlist'
                />
            </div>
        </div>
    );
}
