import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WishlistIntent } from '@/prisma/generated/enums';
import { computeProfileOgKey, computeWishlistOgKey } from '@/src/lib/og/ogHash';

vi.mock('server-only', () => ({}));

const mockGetCachedProfile = vi.fn();
vi.mock('@/src/services/profileService', () => ({
    getCachedPublicProfileByUsername: (...args: unknown[]) => mockGetCachedProfile(...args)
}));

const { buildPublicProfileMetadata } = await import('../profileMetadata');

function makeProfile(overrides: Record<string, unknown> = {}) {
    return {
        status: 'ok' as const,
        userId: 'user_1',
        username: 'misty',
        displayUsername: 'Misty',
        name: 'Misty Waterflower',
        bio: 'Water-type collector',
        socialHandles: {},
        avatar: {
            oauthImage: null,
            avatarCardId: null,
            avatarImageKey: null,
            avatarCrop: null
        },
        createdAt: '2026-01-01T00:00:00.000Z',
        isOwner: false,
        isProfilePublic: true,
        visibility: {
            tradeList: true,
            wishlist: true,
            portfolio: true,
            showPortfolioCostBasis: false
        },
        stats: {
            publicBinderCount: 1,
            tradeItemCount: 2,
            wishlistItemCount: 1,
            memberSince: '2026-01-01T00:00:00.000Z'
        },
        showcase: {
            featuredBinder: null,
            featuredBinderIsPrivate: false,
            spotlightCards: []
        },
        binders: [],
        tradeItems: [],
        wishlistItems: [
            {
                id: 'w1',
                cardId: 'sv3pt5-199',
                cardName: 'Charizard ex',
                cardNumber: '199',
                setName: '151',
                imageKey: 'cards/sv3pt5-199',
                desiredVariant: null,
                desiredCondition: null,
                desiredGradingCompany: null,
                desiredGrade: null,
                intent: WishlistIntent.WANT_TO_BUY,
                note: null,
                marketValue: 120,
                createdAt: '2026-02-01T00:00:00.000Z'
            }
        ],
        portfolio: null,
        ogImages: {
            profileImageKey: null,
            wishlistImageKey: null
        },
        ...overrides
    };
}

describe('buildPublicProfileMetadata OG previews', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        process.env.NEXT_PUBLIC_R2_PUBLIC_URL = 'https://assets.cardledger.io';
    });

    it('points directly to assets.cardledger.io when stored profile OG key matches expected hash', async () => {
        const expected = computeProfileOgKey({
            userId: 'user_1',
            displayUsername: 'Misty',
            name: 'Misty Waterflower',
            bio: 'Water-type collector',
            avatarImageKey: null,
            oauthImage: null,
            avatarCrop: null,
            publicBinderCount: 1,
            tradeItemCount: 2,
            wishlistItemCount: 1,
            previewCards: []
        });
        mockGetCachedProfile.mockResolvedValue(
            makeProfile({
                ogImages: { profileImageKey: expected.key, wishlistImageKey: null }
            })
        );

        const meta = await buildPublicProfileMetadata('misty');
        const images = meta.openGraph?.images as Array<{
            url: string;
            width: number;
            height: number;
            alt?: string;
        }>;
        const twitterImages = meta.twitter?.images as Array<{ url: string; alt?: string }>;
        expect(images[0].url).toBe(`https://assets.cardledger.io/${expected.key}`);
        expect(images[0].width).toBe(1200);
        expect(images[0].height).toBe(630);
        expect(images[0].alt).toBe(
            'Collector profile preview for @Misty — 1 public binder, 2 for trade or sale, 1 on wishlist.'
        );
        expect(twitterImages[0]).toEqual({
            url: `https://assets.cardledger.io/${expected.key}`,
            alt: images[0].alt
        });
        expect(meta.openGraph?.title).toBe('@Misty');
        expect((meta.twitter as { card?: string; title?: string })?.card).toBe('summary_large_image');
        expect((meta.twitter as { title?: string })?.title).toBe('@Misty');
    });

    it('uses versioned lazy write-through /api/og/wishlist fallback when wishlist OG key is null or stale', async () => {
        const expected = computeWishlistOgKey({
            userId: 'user_1',
            displayUsername: 'Misty',
            name: 'Misty Waterflower',
            avatarImageKey: null,
            oauthImage: null,
            avatarCrop: null,
            totalCount: 1,
            wtbCount: 1,
            wttCount: 0,
            previewCardImageKeys: ['cards/sv3pt5-199']
        });
        mockGetCachedProfile.mockResolvedValue(makeProfile());

        const meta = await buildPublicProfileMetadata('misty', {
            key: 'wishlist',
            label: 'Wishlist',
            path: 'wishlist'
        });
        const images = meta.openGraph?.images as Array<{ url: string; alt?: string }>;
        expect(images[0].url).toBe(`/api/og/wishlist/user_1?v=${expected.hash}`);
        expect(images[0].alt).toBe(
            'Wishlist preview for @Misty — 1 card (1 want to buy), showing Charizard ex.'
        );
        expect(meta.description).toBe("Browse @Misty's wishlist on CardLedger.");
        expect(meta.openGraph?.title).toBe('Wishlist — @Misty');
    });

    it('resolves /api/og fallback against Vercel preview origin when VERCEL_ENV=preview', async () => {
        const prevEnv = process.env.VERCEL_ENV;
        const prevBranch = process.env.VERCEL_BRANCH_URL;
        process.env.VERCEL_ENV = 'preview';
        process.env.VERCEL_BRANCH_URL = 'cardledger-git-feat-preview.vercel.app';
        try {
            mockGetCachedProfile.mockResolvedValue(makeProfile());
            const meta = await buildPublicProfileMetadata('misty');
            const images = meta.openGraph?.images as Array<{ url: string }>;
            expect(images[0].url).toMatch(
                /^https:\/\/cardledger-git-feat-preview\.vercel\.app\/api\/og\/profile\/user_1\?v=/
            );
        } finally {
            if (prevEnv === undefined) delete process.env.VERCEL_ENV;
            else process.env.VERCEL_ENV = prevEnv;
            if (prevBranch === undefined) delete process.env.VERCEL_BRANCH_URL;
            else process.env.VERCEL_BRANCH_URL = prevBranch;
        }
    });

    it('omits OG images and sets noindex on private profiles and private sections', async () => {
        mockGetCachedProfile.mockResolvedValue({
            status: 'private',
            userId: 'user_1',
            username: 'misty',
            displayUsername: 'Misty',
            name: 'Misty',
            avatar: {
                oauthImage: null,
                avatarCardId: null,
                avatarImageKey: null,
                avatarCrop: null
            },
            createdAt: '2026-01-01T00:00:00.000Z',
            isOwner: false
        });

        const meta = await buildPublicProfileMetadata('misty');
        expect(meta.openGraph).toBeUndefined();
        expect(meta.robots).toEqual({ index: false, follow: false });
    });
});
