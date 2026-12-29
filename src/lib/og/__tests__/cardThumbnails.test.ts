import { describe, it, expect, vi, afterEach } from 'vitest';
import sharp from 'sharp';

vi.mock('server-only', () => ({}));

const { fetchCardThumbnailDataUri, fetchAvatarDataUri } = await import('../cardThumbnails');

afterEach(() => {
    vi.restoreAllMocks();
});

describe('OG cardThumbnails fallback behavior', () => {
    it('renders the local card-placeholder.avif immediately when imageKey is null without fetching', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');

        const dataUri = await fetchCardThumbnailDataUri(null, {
            width: 192,
            height: 268,
            grayscale: true
        });

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(dataUri).toMatch(/^data:image\/png;base64,/);

        const pngBuf = Buffer.from(dataUri!.replace('data:image/png;base64,', ''), 'base64');
        const meta = await sharp(pngBuf).metadata();
        expect(meta.width).toBe(192);
        expect(meta.height).toBe(268);
    });

    it('falls back to card-placeholder.avif with crop when R2 returns 404', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response('Not Found', { status: 404 })
        );

        const dataUri = await fetchCardThumbnailDataUri('cards/non-existent-card', {
            width: 344,
            height: 496,
            size: 512,
            crop: { x: 50, y: 35, zoom: 1.5, rotate: 0 }
        });

        expect(dataUri).toMatch(/^data:image\/png;base64,/);
        const pngBuf = Buffer.from(dataUri!.replace('data:image/png;base64,', ''), 'base64');
        const meta = await sharp(pngBuf).metadata();
        expect(meta.width).toBe(344);
        expect(meta.height).toBe(496);
    });

    it('returns null instead of card-back placeholder for avatars when card art fails and no OAuth image exists', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response('Not Found', { status: 404 })
        );

        const avatarUri = await fetchAvatarDataUri(
            {
                oauthImage: null,
                avatarCardId: 'missing-card',
                avatarImageKey: 'cards/missing-card',
                avatarCrop: null
            },
            96
        );

        expect(avatarUri).toBeNull();
    });
});
