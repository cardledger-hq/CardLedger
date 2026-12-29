/* eslint-disable @next/next/no-img-element */
import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ReactElement } from 'react';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { resolveBinderColorHex } from '@/src/shared-types/binderView';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from './ogHash';

interface LoadedOgFont {
    name: string;
    data: ArrayBuffer;
    weight: 600 | 700;
    style: 'normal';
}

let cachedOgFonts: LoadedOgFont[] | null = null;

function toArrayBuffer(buf: Buffer): ArrayBuffer {
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

function getOgFonts(): LoadedOgFont[] {
    if (cachedOgFonts !== null) return cachedOgFonts;
    const loaded: LoadedOgFont[] = [];
    try {
        const semiBold = readFileSync(
            path.join(process.cwd(), 'src/lib/og/fonts', 'Inter-SemiBold.ttf')
        );
        loaded.push({
            name: 'Inter',
            data: toArrayBuffer(semiBold),
            weight: 600,
            style: 'normal'
        });
    } catch {
        // Fallback to built-in Satori font if font asset is unavailable
    }
    try {
        const bold = readFileSync(path.join(process.cwd(), 'src/lib/og/fonts', 'Inter-Bold.ttf'));
        loaded.push({
            name: 'Inter',
            data: toArrayBuffer(bold),
            weight: 700,
            style: 'normal'
        });
    } catch {
        // Fallback to built-in Satori font if font asset is unavailable
    }
    cachedOgFonts = loaded;
    return loaded;
}

async function renderElementToJpeg(element: ReactElement): Promise<Buffer> {
    const fonts = getOgFonts();
    const response = new ImageResponse(element, {
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
        ...(fonts.length > 0 ? { fonts } : {})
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

function hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return `rgba(113,113,122,${alpha})`;
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
        return `rgba(113,113,122,${alpha})`;
    }
    return `rgba(${r},${g},${b},${alpha})`;
}

function BrandFooter() {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: '16px'
            }}
        >
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '48px',
                    height: '48px',
                    borderRadius: '11px',
                    background: '#09090b',
                    border: '2.5px solid rgba(255,255,255,0.95)',
                    color: '#ffffff',
                    fontSize: '23px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em'
                }}
            >
                CL
            </div>
            <span
                style={{
                    fontSize: '30px',
                    fontWeight: 600,
                    color: '#d4d4d8',
                    letterSpacing: '-0.02em'
                }}
            >
                cardledger.io
            </span>
        </div>
    );
}

function Eyebrow({
    primary,
    secondary,
    primaryColor = '#e4e4e7'
}: {
    primary: string;
    secondary?: string;
    primaryColor?: string;
}) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: '23px',
                fontWeight: 700
            }}
        >
            <span
                style={{
                    color: primaryColor,
                    letterSpacing: '0.12em',
                    ...(secondary ? { marginRight: '-3px' } : {})
                }}
            >
                {primary}
            </span>
            {secondary && (
                <>
                    <span style={{ color: '#71717a', fontWeight: 700, padding: '0 2px' }}>·</span>
                    <span style={{ color: '#a1a1aa', fontWeight: 600, letterSpacing: '0.1em' }}>
                        {secondary}
                    </span>
                </>
            )}
        </div>
    );
}

interface InlineStatItem {
    value: string;
    label: string;
    valueColor?: string;
}

function InlineStats({ items }: { items: readonly InlineStatItem[] }) {
    return (
        <div
            style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'baseline',
                gap: '18px'
            }}
        >
            {items.map((item, idx) => (
                <div
                    key={`${item.value}-${item.label}`}
                    style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '18px'
                    }}
                >
                    {idx > 0 && (
                        <span
                            style={{
                                fontSize: '28px',
                                fontWeight: 600,
                                color: '#52525b'
                            }}
                        >
                            ·
                        </span>
                    )}
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'baseline',
                            gap: '8px'
                        }}
                    >
                        <span
                            style={{
                                fontSize: '32px',
                                fontWeight: 700,
                                color: item.valueColor ?? '#ffffff',
                                letterSpacing: '-0.02em'
                            }}
                        >
                            {item.value}
                        </span>
                        <span
                            style={{
                                fontSize: '28px',
                                fontWeight: 600,
                                color: '#a1a1aa',
                                letterSpacing: '-0.01em'
                            }}
                        >
                            {item.label}
                        </span>
                    </div>
                </div>
            ))}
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
                    width: '404px',
                    height: '544px',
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
                width: '404px',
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
                            boxShadow: '0 14px 32px rgba(0,0,0,0.55)',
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
    const title = truncateText(input.name, 38);
    const initials = getInitials(input.ownerName, input.displayUsername);
    const titleSize = title.length <= 14 ? '88px' : title.length <= 24 ? '74px' : '60px';

    const statItems: InlineStatItem[] = [
        {
            value: String(totalSlots),
            label: totalSlots === 1 ? 'card' : 'cards'
        }
    ];
    if (input.chaseCount > 0) {
        statItems.push(
            input.completionPercent !== null
                ? {
                      value: `${input.completionPercent}%`,
                      label: 'complete',
                      valueColor: '#6ee7b7'
                  }
                : {
                      value: String(input.chaseCount),
                      label: 'chase',
                      valueColor: '#6ee7b7'
                  }
        );
    }

    return renderElementToJpeg(
        <div
            style={{
                display: 'flex',
                width: '1200px',
                height: '630px',
                background: 'linear-gradient(135deg, #09090b 0%, #121217 55%, #16161d 100%)',
                color: '#fafafa',
                fontFamily: 'Inter, sans-serif',
                position: 'relative',
                overflow: 'hidden'
            }}
        >
            {/* Subtle spine-tinted ambient glow behind the right card showcase */}
            <div
                style={{
                    display: 'flex',
                    position: 'absolute',
                    right: '-60px',
                    top: '-40px',
                    width: '680px',
                    height: '710px',
                    background: `radial-gradient(circle at 55% 50%, ${hexToRgba(spineHex, 0.24)} 0%, ${hexToRgba(spineHex, 0.06)} 46%, rgba(9,9,11,0) 74%)`
                }}
            />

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
                    padding: '38px 52px',
                    gap: '44px',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    position: 'relative'
                }}
            >
                {/* Left metadata column — clean eyebrow, optically centered bold hero, bottom brand */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        flex: 1,
                        height: '554px'
                    }}
                >
                    <Eyebrow primary='BINDER' secondary={`${input.cols}×${input.rows} SPREAD`} />

                    {/* Optically centered hero block */}
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            paddingBottom: '6px'
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                fontSize: titleSize,
                                fontWeight: 700,
                                lineHeight: 1.05,
                                color: '#ffffff',
                                letterSpacing: '-0.035em'
                            }}
                        >
                            {title}
                        </div>

                        {/* Creator attribution */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '16px',
                                marginTop: '30px'
                            }}
                        >
                            <AvatarBubble
                                dataUri={input.avatarDataUri}
                                initials={initials}
                                size={62}
                            />
                            <span
                                style={{
                                    fontSize: '34px',
                                    fontWeight: 600,
                                    color: '#f4f4f5',
                                    letterSpacing: '-0.02em'
                                }}
                            >
                                by @{input.displayUsername}
                            </span>
                        </div>

                        {/* Clean typographic stats row */}
                        <div style={{ display: 'flex', marginTop: '32px' }}>
                            <InlineStats items={statItems} />
                        </div>
                    </div>

                    <BrandFooter />
                </div>

                {/* Right visual panel */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '412px',
                        height: '554px',
                        flexShrink: 0
                    }}
                >
                    {input.coverDataUri ? (
                        <div
                            style={{
                                display: 'flex',
                                width: '364px',
                                height: '508px',
                                borderRadius: '18px',
                                overflow: 'hidden',
                                border: '1px solid rgba(255,255,255,0.2)',
                                boxShadow: '0 24px 54px rgba(0,0,0,0.68)',
                                background: '#18181b'
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    width: '12px',
                                    height: '508px',
                                    background: spineHex,
                                    flexShrink: 0
                                }}
                            />
                            <img
                                src={input.coverDataUri}
                                alt=''
                                width={352}
                                height={508}
                                style={{
                                    width: '352px',
                                    height: '508px',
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
    const headline = truncateText(input.name || `@${input.displayUsername}`, 26);
    const bio = input.bio ? truncateText(input.bio, 78) : null;
    const initials = getInitials(input.name, input.displayUsername);

    const profileStats: InlineStatItem[] = [
        {
            value: String(input.publicBinderCount),
            label: input.publicBinderCount === 1 ? 'binder' : 'binders'
        }
    ];
    if (input.tradeItemCount !== null && input.tradeItemCount > 0) {
        profileStats.push({
            value: String(input.tradeItemCount),
            label: 'FT/FS',
            valueColor: '#7dd3fc'
        });
    }
    if (input.wishlistItemCount !== null && input.wishlistItemCount > 0) {
        profileStats.push({
            value: String(input.wishlistItemCount),
            label: 'wishlist',
            valueColor: '#c4b5fd'
        });
    }

    return renderElementToJpeg(
        <div
            style={{
                display: 'flex',
                width: '1200px',
                height: '630px',
                background: 'linear-gradient(135deg, #09090b 0%, #121319 55%, #161722 100%)',
                color: '#fafafa',
                fontFamily: 'Inter, sans-serif',
                padding: '38px 52px',
                gap: '44px',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'relative',
                overflow: 'hidden'
            }}
        >
            {/* Subtle ambient glow behind card showcase */}
            <div
                style={{
                    display: 'flex',
                    position: 'absolute',
                    right: '-60px',
                    top: '-40px',
                    width: '680px',
                    height: '710px',
                    background:
                        'radial-gradient(circle at 55% 50%, rgba(14,165,233,0.18) 0%, rgba(14,165,233,0.05) 46%, rgba(9,9,11,0) 74%)'
                }}
            />

            {/* Left identity column */}
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    flex: 1,
                    height: '554px',
                    position: 'relative'
                }}
            >
                <Eyebrow primary='COLLECTOR PROFILE' />

                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        paddingBottom: '6px'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '22px' }}>
                        <AvatarBubble
                            dataUri={input.avatarDataUri}
                            initials={initials}
                            size={104}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <span
                                style={{
                                    fontSize: headline.length > 18 ? '48px' : '60px',
                                    fontWeight: 700,
                                    lineHeight: 1.06,
                                    color: '#ffffff',
                                    letterSpacing: '-0.03em'
                                }}
                            >
                                {headline}
                            </span>
                            <span
                                style={{
                                    fontSize: '32px',
                                    fontWeight: 600,
                                    color: '#a1a1aa'
                                }}
                            >
                                @{input.displayUsername}
                            </span>
                        </div>
                    </div>

                    {bio && (
                        <div
                            style={{
                                display: 'flex',
                                marginTop: '24px',
                                fontSize: '26px',
                                fontWeight: 600,
                                lineHeight: 1.35,
                                color: '#d4d4d8'
                            }}
                        >
                            {bio}
                        </div>
                    )}

                    <div style={{ display: 'flex', marginTop: '28px' }}>
                        <InlineStats items={profileStats} />
                    </div>
                </div>

                <BrandFooter />
            </div>

            {/* Right spotlight / binder card showcase */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '412px',
                    height: '554px',
                    flexShrink: 0,
                    position: 'relative'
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

    const wishlistStats: InlineStatItem[] = [
        {
            value: String(input.totalCount),
            label: input.totalCount === 1 ? 'card' : 'cards'
        }
    ];
    if (input.wtbCount > 0) {
        wishlistStats.push({
            value: String(input.wtbCount),
            label: 'WTB',
            valueColor: '#6ee7b7'
        });
    }
    if (input.wttCount > 0) {
        wishlistStats.push({
            value: String(input.wttCount),
            label: 'WTT',
            valueColor: '#7dd3fc'
        });
    }

    return renderElementToJpeg(
        <div
            style={{
                display: 'flex',
                width: '1200px',
                height: '630px',
                background: 'linear-gradient(135deg, #09090b 0%, #12141c 55%, #161724 100%)',
                color: '#fafafa',
                fontFamily: 'Inter, sans-serif',
                padding: '38px 52px',
                gap: '44px',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'relative',
                overflow: 'hidden'
            }}
        >
            {/* Subtle violet ambient glow behind wishlist showcase */}
            <div
                style={{
                    display: 'flex',
                    position: 'absolute',
                    right: '-60px',
                    top: '-40px',
                    width: '680px',
                    height: '710px',
                    background:
                        'radial-gradient(circle at 55% 50%, rgba(139,92,246,0.2) 0%, rgba(139,92,246,0.05) 46%, rgba(9,9,11,0) 74%)'
                }}
            />

            {/* Left column */}
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    flex: 1,
                    height: '554px',
                    position: 'relative'
                }}
            >
                <Eyebrow primary='WISHLIST' primaryColor='#c4b5fd' />

                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        paddingBottom: '6px'
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            fontSize: '64px',
                            fontWeight: 700,
                            lineHeight: 1.06,
                            color: '#ffffff',
                            letterSpacing: '-0.03em'
                        }}
                    >
                        {truncateText(`@${input.displayUsername}'s Wishlist`, 32)}
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '16px',
                            marginTop: '28px'
                        }}
                    >
                        <AvatarBubble
                            dataUri={input.avatarDataUri}
                            initials={initials}
                            size={60}
                        />
                        <span
                            style={{
                                fontSize: '32px',
                                fontWeight: 600,
                                color: '#e4e4e7'
                            }}
                        >
                            {input.name
                                ? truncateText(input.name, 26)
                                : `@${input.displayUsername}`}
                        </span>
                    </div>

                    <div style={{ display: 'flex', marginTop: '30px' }}>
                        <InlineStats items={wishlistStats} />
                    </div>
                </div>

                <BrandFooter />
            </div>

            {/* Right 4-card wishlist grid */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '412px',
                    height: '554px',
                    flexShrink: 0,
                    position: 'relative'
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
