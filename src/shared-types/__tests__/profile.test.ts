import { describe, it, expect } from 'vitest';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import {
    canViewProfile,
    canViewProfileSection,
    getUsernameCooldownStatus,
    normalizeAndValidateSocialHandles,
    normalizeBio,
    normalizeCardArtCrop,
    USERNAME_CHANGE_COOLDOWN_MS,
    validateUsername
} from '../profile';

describe('shared-types/profile', () => {
    it('validates usernames, allows hyphens/underscores, and blocks reserved slugs', () => {
        expect(validateUsername('Misty_Fan-99')).toEqual({
            ok: true,
            normalized: 'misty_fan-99',
            display: 'Misty_Fan-99'
        });

        expect(validateUsername('ab').ok).toBe(false);
        expect(validateUsername('a'.repeat(21)).ok).toBe(false);
        expect(validateUsername('bad name!').ok).toBe(false);

        for (const reserved of [
            'admin',
            'api',
            'dashboard',
            'settings',
            'u',
            'b',
            'pokedex',
            'collection',
            'binders',
            'wishlist',
            'portfolio',
            'guest',
            'trade',
            'decks',
            'packs'
        ]) {
            expect(validateUsername(reserved).ok).toBe(false);
            expect(validateUsername(reserved.toUpperCase()).ok).toBe(false);
        }
    });

    it('enforces the 30-day @username cooldown only after a previous change', () => {
        const now = new Date('2026-06-01T00:00:00Z');
        expect(getUsernameCooldownStatus(null, null, now).canChange).toBe(true);
        expect(getUsernameCooldownStatus('misty', null, now).canChange).toBe(true);

        const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
        const blocked = getUsernameCooldownStatus('misty', fiveDaysAgo, now);
        expect(blocked.canChange).toBe(false);
        expect(blocked.daysRemaining).toBe(25);
        expect(blocked.nextAvailableAt).toBeInstanceOf(Date);

        const thirtyDaysAgo = new Date(now.getTime() - USERNAME_CHANGE_COOLDOWN_MS);
        expect(getUsernameCooldownStatus('misty', thirtyDaysAgo, now).canChange).toBe(true);
    });

    it('normalizes pasted social URLs and rejects unsafe schemes', () => {
        expect(
            normalizeAndValidateSocialHandles({
                reddit: 'https://www.reddit.com/u/AshKetchum',
                discord: '@ash.ketchum',
                instagram: 'https://instagram.com/ash_cards/',
                x: 'https://x.com/AshCards'
            })
        ).toEqual({
            ok: true,
            value: {
                reddit: 'AshKetchum',
                discord: 'ash.ketchum',
                instagram: 'ash_cards',
                x: 'AshCards'
            }
        });

        expect(normalizeAndValidateSocialHandles({ reddit: 'javascript:alert(1)' }).ok).toBe(false);
        expect(normalizeAndValidateSocialHandles({ x: 'waytoolonghandlename123' }).ok).toBe(false);
        expect(normalizeAndValidateSocialHandles({ reddit: '   ', x: '' })).toEqual({
            ok: true,
            value: null
        });
    });

    it('clamps card-art crop parameters and normalizes bio', () => {
        expect(normalizeCardArtCrop({ x: -10, y: 120, zoom: 10, rotate: 270 })).toEqual({
            x: 0,
            y: 100,
            zoom: 4,
            rotate: 180
        });
        expect(normalizeCardArtCrop({ x: 50, y: 50, zoom: 1, rotate: 0 })).toEqual({
            x: 50,
            y: 50,
            zoom: 1
        });
        expect(normalizeCardArtCrop('bad')).toBeNull();

        expect(normalizeBio('   ')).toEqual({ ok: true, value: null });
        expect(normalizeBio('x'.repeat(201)).ok).toBe(false);
        expect(normalizeBio('  Chasing base set holos  ')).toEqual({
            ok: true,
            value: 'Chasing base set holos'
        });
    });

    it('enforces profile and section visibility rules', () => {
        expect(canViewProfile({ isProfilePublic: false, isOwner: false })).toBe(false);
        expect(canViewProfile({ isProfilePublic: false, isOwner: true })).toBe(true);
        expect(canViewProfile({ isProfilePublic: true, isOwner: false })).toBe(true);

        // Private profile overrides even explicit PUBLIC section settings for non-owners
        expect(
            canViewProfileSection({
                isProfilePublic: false,
                sectionVisibility: ProfileSectionVisibility.PUBLIC,
                isOwner: false
            })
        ).toBe(false);

        expect(
            canViewProfileSection({
                isProfilePublic: true,
                sectionVisibility: ProfileSectionVisibility.PRIVATE,
                isOwner: false
            })
        ).toBe(false);

        expect(
            canViewProfileSection({
                isProfilePublic: true,
                sectionVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                isOwner: false
            })
        ).toBe(true);

        expect(
            canViewProfileSection({
                isProfilePublic: false,
                sectionVisibility: ProfileSectionVisibility.PRIVATE,
                isOwner: true
            })
        ).toBe(true);
    });
});
