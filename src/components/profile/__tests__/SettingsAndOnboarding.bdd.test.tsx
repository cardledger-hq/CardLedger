import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import { SettingsClient } from '@/src/app/settings/_components/SettingsClient';
import { UsernameOnboardingBanner } from '../UsernameOnboardingBanner';
import { useProfileStore, type FrontendUserProfile } from '@/src/lib/store/profileStore';

const mockPush = vi.fn();
const mockCheckUsernameQuery = vi.fn();
const mockDeleteAccountMutate = vi.fn();
const mockClearLocalUserData = vi.fn();
let mockOffline = false;

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockPush, refresh: vi.fn() })
}));

vi.mock('idb-keyval', () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/src/providers/SessionProvider', () => ({
    useAuthSession: () => ({
        data: {
            user: {
                id: 'user_1',
                name: 'Misty',
                email: 'misty@example.com',
                image: null
            }
        }
    })
}));

vi.mock('@/src/providers/OfflineProvider', () => ({
    useIsOffline: () => mockOffline
}));

vi.mock('@/src/utils/trpc', () => ({
    trpcClient: {
        profile: {
            checkUsername: { query: (...args: unknown[]) => mockCheckUsernameQuery(...args) },
            deleteAccount: { mutate: (...args: unknown[]) => mockDeleteAccountMutate(...args) }
        }
    }
}));

vi.mock('@/src/lib/logoutCleanup', () => ({
    clearLocalUserData: () => mockClearLocalUserData()
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn()
    }
}));

vi.mock('@/src/components/cards/CardArtCropEditor', () => ({
    CardArtCropEditor: () => <div data-testid='card-art-crop-editor' />
}));

function makeStoredProfile(overrides: Partial<FrontendUserProfile> = {}): FrontendUserProfile {
    return {
        id: 'user_1',
        name: 'Misty',
        image: null,
        username: 'misty',
        displayUsername: 'Misty',
        usernameUpdatedAt: null,
        bio: 'Water collector',
        socialHandles: { reddit: 'misty_tcg' },
        isProfilePublic: true,
        wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
        showPortfolioCostBasis: false,
        avatarCardId: null,
        avatarCrop: null,
        showcaseBinderId: null,
        updatedAt: new Date('2026-06-01T00:00:00Z'),
        createdAt: new Date('2026-01-01T00:00:00Z'),
        ...overrides
    };
}

describe('SettingsClient & UsernameOnboardingBanner (BDD)', () => {
    const mockInitialize = vi.fn().mockResolvedValue(undefined);
    const mockUpdateDisplay = vi.fn().mockResolvedValue(true);
    const mockClaimOrUpdateUsername = vi.fn().mockResolvedValue({ ok: true });
    const mockUpdatePrivacy = vi.fn().mockResolvedValue({ ok: true });

    beforeEach(() => {
        vi.clearAllMocks();
        mockOffline = false;
        window.sessionStorage.clear();
        useProfileStore.setState({
            userId: 'user_1',
            profile: makeStoredProfile(),
            showcaseCards: [],
            lastSynced: Date.now(),
            offline_mutations: [],
            status: 'ready_from_network',
            initialize: mockInitialize,
            updateDisplay: mockUpdateDisplay,
            claimOrUpdateUsername: mockClaimOrUpdateUsername,
            updatePrivacy: mockUpdatePrivacy
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('Given an OAuth user without a @username, When they open the onboarding modal and claim an available handle, Then it blocks reserved handles and navigates to /u/<slug>', async () => {
        useProfileStore.setState({
            profile: makeStoredProfile({ username: null, displayUsername: null })
        });
        mockCheckUsernameQuery.mockResolvedValue({
            available: true,
            error: null,
            normalized: 'misty_tcg'
        });

        render(<UsernameOnboardingBanner />);

        expect(screen.getByText(/Claim a/i)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Claim @username/i }));

        const input = screen.getByLabelText(/^Username$/i);
        const submitBtn = screen.getByRole('button', { name: /^Claim username$/i });

        // Reserved handle shows inline error and keeps submit disabled
        fireEvent.change(input, { target: { value: 'admin' } });
        expect(screen.getByText(/reserved/i)).toBeTruthy();
        expect(submitBtn.hasAttribute('disabled')).toBe(true);

        // Valid available handle enables submit after debounce and invokes claimOrUpdateUsername
        fireEvent.change(input, { target: { value: 'Misty_TCG' } });
        await waitFor(() => {
            expect(screen.getByText(/cardledger\.io\/u\/misty_tcg is available/i)).toBeTruthy();
        });
        expect(submitBtn.hasAttribute('disabled')).toBe(false);

        fireEvent.click(submitBtn);
        await waitFor(() => {
            expect(mockClaimOrUpdateUsername).toHaveBeenCalledWith('Misty_TCG');
            expect(mockPush).toHaveBeenCalledWith('/u/misty_tcg');
        });
    });

    it('Given a signed-in user on /settings, When editing bio/socials and privacy drafts, Then save buttons gate on dirty state and privacy saves atomically', async () => {
        render(<SettingsClient />);

        // Save profile info starts disabled until bio or socials change
        const saveInfoBtn = screen.getByRole('button', { name: /Save profile info/i });
        expect(saveInfoBtn.hasAttribute('disabled')).toBe(true);

        fireEvent.change(screen.getByLabelText(/^Bio$/i), {
            target: { value: 'Updated collector bio' }
        });
        expect(saveInfoBtn.hasAttribute('disabled')).toBe(false);

        fireEvent.click(saveInfoBtn);
        await waitFor(() => {
            expect(mockUpdateDisplay).toHaveBeenCalledWith({
                bio: 'Updated collector bio',
                socialHandles: {
                    reddit: 'misty_tcg',
                    discord: null,
                    instagram: null,
                    x: null
                }
            });
        });

        // Privacy changes stay local draft until Save privacy settings is clicked
        const savePrivacyBtn = screen.getByRole('button', { name: /Save privacy settings/i });
        expect(savePrivacyBtn.hasAttribute('disabled')).toBe(true);

        const costBasisToggle = screen.getByRole('checkbox', {
            name: /Show card spending & cost basis/i
        });
        fireEvent.click(costBasisToggle);
        expect(mockUpdatePrivacy).not.toHaveBeenCalled();
        expect(savePrivacyBtn.hasAttribute('disabled')).toBe(false);

        // Reset reverts dirty draft cleanly
        fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
        expect(savePrivacyBtn.hasAttribute('disabled')).toBe(true);

        // Toggle again and save atomically
        fireEvent.click(costBasisToggle);
        fireEvent.click(savePrivacyBtn);
        await waitFor(() => {
            expect(mockUpdatePrivacy).toHaveBeenCalledWith({
                isProfilePublic: true,
                wishlistVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                tradeListVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                portfolioVisibility: ProfileSectionVisibility.INHERIT_PROFILE,
                showPortfolioCostBasis: true
            });
        });
    });

    it('Given an offline user on /settings, When viewing connectivity states, Then online-only controls disable while offline bio saves still succeed', async () => {
        mockOffline = true;
        render(<SettingsClient />);

        expect(screen.getByText(/You're offline\./i)).toBeTruthy();
        expect(screen.getAllByText(/Works offline · reconnect to sync/i)).toHaveLength(2);
        expect(screen.getAllByText(/Requires internet/i)).toHaveLength(3);

        expect(screen.getByLabelText(/^Username$/i).hasAttribute('disabled')).toBe(true);
        expect(
            screen.getByRole('button', { name: /Save privacy settings/i }).hasAttribute('disabled')
        ).toBe(true);
        expect(
            screen.getByRole('button', { name: /Delete account/i }).hasAttribute('disabled')
        ).toBe(true);

        // Bio still saves offline
        fireEvent.change(screen.getByLabelText(/^Bio$/i), {
            target: { value: 'Offline bio edit' }
        });
        fireEvent.click(screen.getByRole('button', { name: /Save profile info/i }));
        await waitFor(() => {
            expect(mockUpdateDisplay).toHaveBeenCalledWith(
                expect.objectContaining({ bio: 'Offline bio edit' })
            );
        });
    });

    it('Given active username cooldown, Then renaming to a different handle is blocked while casing-only update stays allowed', () => {
        useProfileStore.setState({
            profile: makeStoredProfile({
                username: 'misty',
                displayUsername: 'Misty',
                usernameUpdatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
            })
        });

        render(<SettingsClient />);
        expect(screen.getByText(/You can change your username again in/i)).toBeTruthy();

        const usernameInput = screen.getByLabelText(/^Username$/i);
        const saveUsernameBtn = screen.getByRole('button', { name: /Save username/i });

        // Different handle blocked by cooldown
        fireEvent.change(usernameInput, { target: { value: 'brock' } });
        expect(saveUsernameBtn.hasAttribute('disabled')).toBe(true);

        // Casing-only change allowed immediately
        fireEvent.change(usernameInput, { target: { value: 'MISTY' } });
        expect(saveUsernameBtn.hasAttribute('disabled')).toBe(false);
    });

    it('Given a user confirming account deletion, When typing exact DELETE <username>, Then deleteAccount and clearLocalUserData execute', async () => {
        mockDeleteAccountMutate.mockResolvedValue({ success: true });
        mockClearLocalUserData.mockResolvedValue(undefined);

        render(<SettingsClient />);
        fireEvent.click(screen.getByRole('button', { name: /^Delete account$/i }));

        const confirmInput = screen.getByLabelText(/Type DELETE misty to confirm/i);
        const deleteBtn = screen.getByRole('button', { name: /Delete account permanently/i });

        expect(deleteBtn.hasAttribute('disabled')).toBe(true);

        fireEvent.change(confirmInput, { target: { value: 'DELETE' } });
        expect(deleteBtn.hasAttribute('disabled')).toBe(true);

        fireEvent.change(confirmInput, { target: { value: 'DELETE misty' } });
        expect(deleteBtn.hasAttribute('disabled')).toBe(false);

        fireEvent.click(deleteBtn);
        await waitFor(() => {
            expect(mockDeleteAccountMutate).toHaveBeenCalledWith({
                confirmation: 'DELETE misty'
            });
            expect(mockClearLocalUserData).toHaveBeenCalledTimes(1);
        });
    });
});
