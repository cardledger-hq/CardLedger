import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    cacheLife: vi.fn(),
    cacheTag: vi.fn(),
    revalidateTag: vi.fn()
}));

const mockPrisma = {
    ogImageCache: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
        deleteMany: vi.fn()
    },
    binder: {
        findFirst: vi.fn(),
        findMany: vi.fn()
    },
    user: {
        findUnique: vi.fn()
    },
    showcaseCard: {
        findMany: vi.fn()
    },
    collectionEntry: {
        count: vi.fn()
    },
    wishlistItem: {
        count: vi.fn(),
        findMany: vi.fn()
    }
};

const mockR2Send = vi.fn();
const mockRenderBinder = vi.fn(async () => Buffer.from('jpeg-binder-bytes'));
const mockRenderProfile = vi.fn(async () => Buffer.from('jpeg-profile-bytes'));
const mockRenderWishlist = vi.fn(async () => Buffer.from('jpeg-wishlist-bytes'));

vi.mock('@/src/lib/prisma', () => ({ prisma: mockPrisma }));
vi.mock('@/src/lib/r2', () => ({ r2: { send: (...args: unknown[]) => mockR2Send(...args) } }));
vi.mock('@/src/lib/og/cardThumbnails', () => ({
    fetchAvatarDataUri: vi.fn(async () => null),
    fetchCardThumbnailDataUri: vi.fn(async () => null)
}));
vi.mock('@/src/lib/og/templates', () => ({
    renderBinderOgJpeg: mockRenderBinder,
    renderProfileOgJpeg: mockRenderProfile,
    renderWishlistOgJpeg: mockRenderWishlist
}));

const { computeBinderOgKey } = await import('@/src/lib/og/ogHash');
const {
    resolveOrGenerateBinderOg,
    purgeBinderOgImage,
    purgeUserOgImages
} = await import('@/src/services/ogImageService');

describe('ogImageService', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        vi.clearAllMocks();
        process.env.CLOUDFLARE_ACCOUNT_ID = 'acc_123';
        process.env.R2_ACCESS_KEY_ID = 'key_123';
        process.env.R2_SECRET_ACCESS_KEY = 'secret_123';
        process.env.R2_BUCKET_NAME = 'cardledger-assets';
        process.env.NEXT_PUBLIC_R2_PUBLIC_URL = 'https://assets.cardledger.io';
        mockR2Send.mockResolvedValue({});
        mockPrisma.ogImageCache.findUnique.mockResolvedValue(null);
        mockPrisma.ogImageCache.findMany.mockResolvedValue([]);
        mockPrisma.ogImageCache.upsert.mockResolvedValue({});
        mockPrisma.ogImageCache.deleteMany.mockResolvedValue({ count: 1 });
    });

    afterEach(() => {
        process.env = { ...originalEnv };
    });

    it('returns not_found for private profiles or private binders without rendering', async () => {
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b1',
            name: 'Secret Binder',
            slug: 'secret',
            description: null,
            cols: 3,
            rows: 3,
            color: 'slate',
            coverCardId: null,
            coverCrop: null,
            coverCard: null,
            user: {
                id: 'u1',
                username: 'ash',
                displayUsername: 'Ash',
                name: 'Ash',
                image: null,
                isProfilePublic: false,
                avatarCardId: null,
                avatarCrop: null,
                avatarCard: null
            },
            entries: []
        });

        const result = await resolveOrGenerateBinderOg('b1');
        expect(result).toEqual({ status: 'not_found' });
        expect(mockRenderBinder).not.toHaveBeenCalled();
        expect(mockR2Send).not.toHaveBeenCalled();
    });

    it('redirects straight to R2 without re-rendering when stored OgImageCache key already matches hash (anti-DoS)', async () => {
        const expected = computeBinderOgKey({
            binderId: 'b1',
            name: '151 Set',
            description: null,
            displayUsername: 'Ash',
            avatarImageKey: null,
            oauthImage: null,
            avatarCrop: null,
            color: 'fire',
            cols: 3,
            rows: 3,
            ownedCount: 0,
            chaseCount: 0,
            completionPercent: null,
            coverImageKey: null,
            coverCrop: null,
            previewCards: []
        });
        const withDesc = computeBinderOgKey({
            binderId: 'b1',
            name: '151 Set',
            description: 'Updated description',
            displayUsername: 'Ash',
            avatarImageKey: null,
            oauthImage: null,
            avatarCrop: null,
            color: 'fire',
            cols: 3,
            rows: 3,
            ownedCount: 0,
            chaseCount: 0,
            completionPercent: null,
            coverImageKey: null,
            coverCrop: null,
            previewCards: []
        });
        expect(withDesc.hash).not.toBe(expected.hash);

        mockPrisma.ogImageCache.findUnique.mockResolvedValue({ imageKey: expected.key });
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b1',
            name: '151 Set',
            slug: '151-set',
            description: null,
            cols: 3,
            rows: 3,
            color: 'fire',
            coverCardId: null,
            coverCrop: null,
            coverCard: null,
            user: {
                id: 'u1',
                username: 'ash',
                displayUsername: 'Ash',
                name: 'Ash',
                image: null,
                isProfilePublic: true,
                avatarCardId: null,
                avatarCrop: null,
                avatarCard: null
            },
            entries: []
        });

        const result = await resolveOrGenerateBinderOg('b1');
        expect(result).toEqual({
            status: 'redirect',
            url: `https://assets.cardledger.io/${expected.key}`
        });
        expect(mockRenderBinder).not.toHaveBeenCalled();
        expect(mockR2Send).not.toHaveBeenCalled();
    });

    it('renders once on cache miss, uploads JPEG to R2, upserts OgImageCache, and deletes previous key', async () => {
        mockPrisma.ogImageCache.findUnique.mockResolvedValue({
            imageKey: 'og/binders/b1-oldhash.jpg'
        });
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b1',
            name: '151 Set',
            slug: '151-set',
            description: 'Master set',
            cols: 4,
            rows: 3,
            color: 'water',
            coverCardId: null,
            coverCrop: null,
            coverCard: null,
            user: {
                id: 'u1',
                username: 'ash',
                displayUsername: 'Ash',
                name: 'Ash',
                image: null,
                isProfilePublic: true,
                avatarCardId: null,
                avatarCrop: null,
                avatarCard: null
            },
            entries: []
        });

        const result = await resolveOrGenerateBinderOg('b1');
        expect(result.status).toBe('image');
        expect(mockRenderBinder).toHaveBeenCalledTimes(1);
        // 1 PutObjectCommand + 1 DeleteObjectCommand for old key
        expect(mockR2Send).toHaveBeenCalledTimes(2);
        expect(mockPrisma.ogImageCache.upsert).toHaveBeenCalledTimes(1);
    });

    it('purges R2 objects and clears OgImageCache rows when flipping private', async () => {
        await purgeBinderOgImage('b1', 'og/binders/b1-abc123.jpg');
        expect(mockPrisma.ogImageCache.deleteMany).toHaveBeenCalledWith({
            where: { entityType: 'binder', entityId: 'b1' }
        });
        expect(mockR2Send).toHaveBeenCalledTimes(1);

        vi.clearAllMocks();
        mockPrisma.ogImageCache.findMany
            .mockResolvedValueOnce([
                { imageKey: 'og/profiles/u1-111.jpg' },
                { imageKey: 'og/wishlists/u1-222.jpg' }
            ])
            .mockResolvedValueOnce([{ imageKey: 'og/binders/b1-333.jpg' }]);
        mockPrisma.binder.findMany.mockResolvedValue([{ id: 'b1' }]);

        await purgeUserOgImages('u1', { profile: true, wishlist: true, binders: true });
        expect(mockR2Send).toHaveBeenCalledTimes(3);
    });

    it('gracefully skips R2 uploads when R2 env vars are unset', async () => {
        delete process.env.R2_BUCKET_NAME;
        mockPrisma.binder.findFirst.mockResolvedValue({
            id: 'b2',
            name: 'Local Binder',
            slug: 'local',
            description: null,
            cols: 3,
            rows: 3,
            color: 'slate',
            coverCardId: null,
            coverCrop: null,
            coverCard: null,
            user: {
                id: 'u1',
                username: 'ash',
                displayUsername: 'Ash',
                name: 'Ash',
                image: null,
                isProfilePublic: true,
                avatarCardId: null,
                avatarCrop: null,
                avatarCard: null
            },
            entries: []
        });

        const result = await resolveOrGenerateBinderOg('b2');
        expect(result.status).toBe('image');
        expect(mockR2Send).not.toHaveBeenCalled();
        expect(mockPrisma.ogImageCache.upsert).not.toHaveBeenCalled();
    });
});
