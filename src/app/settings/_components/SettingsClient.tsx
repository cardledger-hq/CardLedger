'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle
} from '@/src/components/ui/alert-dialog';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Skeleton } from '@/src/components/ui/skeleton';
import { useAuthSession } from '@/src/providers/SessionProvider';
import { useIsOffline } from '@/src/providers/OfflineProvider';
import {
    FrontendUserProfile,
    useProfileStore
} from '@/src/lib/store/profileStore';
import { useCardStore } from '@/src/lib/store/cardStore';
import { clearLocalUserData } from '@/src/lib/logoutCleanup';
import { trpcClient } from '@/src/utils/trpc';
import { ProfileSectionVisibility } from '@/prisma/generated/enums';
import {
    CardArtCrop,
    DEFAULT_CARD_ART_CROP,
    getUsernameCooldownStatus,
    MAX_BIO_LENGTH,
    PROFILE_SECTION_VISIBILITY_OPTIONS,
    SOCIAL_PLATFORMS,
    SocialPlatformKey,
    validateUsername
} from '@/src/shared-types/profile';
import { CardArtCropEditor } from '@/src/components/cards/CardArtCropEditor';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import {
    AlertTriangle,
    Check,
    Copy,
    ExternalLink,
    Globe,
    Loader2,
    Lock,
    Shield,
    Trash2,
    WifiOff,
    X
} from 'lucide-react';
import { toast } from 'sonner';

function SettingsSkeleton() {
    return (
        <div className='mx-auto max-w-4xl animate-pulse space-y-6 px-4 py-8 lg:px-8'>
            <Skeleton className='h-8 w-40' />
            {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className='h-44 w-full rounded-xl' />
            ))}
        </div>
    );
}

function SectionConnectivityBadge({
    mode,
    isOffline
}: {
    mode: 'offline-ready' | 'online-only';
    isOffline: boolean;
}) {
    if (!isOffline) return null;
    if (mode === 'offline-ready') {
        return (
            <span className='inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400'>
                <Check className='h-3 w-3' aria-hidden='true' />
                Works offline · reconnect to sync
            </span>
        );
    }
    return (
        <span className='inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400'>
            <WifiOff className='h-3 w-3' aria-hidden='true' />
            Requires internet
        </span>
    );
}

function VisibilityToggleGroup({
    label,
    description,
    value,
    onChange,
    disabled,
    muted
}: {
    label: string;
    description: string;
    value: ProfileSectionVisibility;
    onChange: (next: ProfileSectionVisibility) => void;
    disabled: boolean;
    muted?: boolean;
}) {
    return (
        <div
            className={`flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between ${
                muted ? 'opacity-60' : ''
            }`}
        >
            <div className='space-y-0.5'>
                <p className='text-sm font-medium text-foreground'>{label}</p>
                <p className='text-xs text-muted-foreground'>{description}</p>
            </div>
            <div
                role='group'
                aria-label={label}
                className='grid shrink-0 grid-cols-3 rounded-md border border-border bg-muted/40 p-0.5'
            >
                {PROFILE_SECTION_VISIBILITY_OPTIONS.map((opt) => {
                    const active = value === opt.value;
                    return (
                        <button
                            key={opt.value}
                            type='button'
                            disabled={disabled}
                            aria-pressed={active}
                            onClick={() => onChange(opt.value)}
                            className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                active
                                    ? 'bg-card text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export function SettingsClient() {
    const { data: session } = useAuthSession();
    const isOffline = useIsOffline();

    const profile = useProfileStore((s) => s.profile);
    const status = useProfileStore((s) => s.status);
    const initializeProfile = useProfileStore((s) => s.initialize);

    useEffect(() => {
        const userId = session?.user?.id;
        if (!userId) return;
        void initializeProfile(userId);
    }, [session?.user?.id, initializeProfile]);

    if (!profile && (status === 'idle' || status === 'loading')) {
        return <SettingsSkeleton />;
    }

    if (!profile) {
        return (
            <div className='mx-auto max-w-2xl px-4 py-12 text-center'>
                <p className='text-sm text-muted-foreground'>
                    Unable to load your profile settings right now. Please try again when online.
                </p>
            </div>
        );
    }

    return (
        <SettingsContent
            key={profile.id}
            profile={profile}
            userEmail={session?.user?.email ?? null}
            isOffline={isOffline}
        />
    );
}

function SettingsContent({
    profile,
    userEmail,
    isOffline
}: {
    profile: FrontendUserProfile;
    userEmail: string | null;
    isOffline: boolean;
}) {
    const updateDisplay = useProfileStore((s) => s.updateDisplay);
    const claimOrUpdateUsername = useProfileStore((s) => s.claimOrUpdateUsername);
    const updatePrivacy = useProfileStore((s) => s.updatePrivacy);
    const cardMap = useCardStore((s) => s.cardMap);

    // ─── Section 1: @username (online-only) ─────────────────────────────────
    const [usernameInput, setUsernameInput] = useState(
        profile.displayUsername ?? profile.username ?? ''
    );
    const [checkingUsername, setCheckingUsername] = useState(false);
    const [usernameCheckResult, setUsernameCheckResult] = useState<{
        normalized: string;
        available: boolean | null;
        error: string | null;
    } | null>(null);
    const [savingUsername, setSavingUsername] = useState(false);

    const cooldown = useMemo(
        () => getUsernameCooldownStatus(profile.username, profile.usernameUpdatedAt),
        [profile.username, profile.usernameUpdatedAt]
    );

    const usernameValidation =
        usernameInput.trim().length > 0 ? validateUsername(usernameInput) : null;
    const validUsernameDisplay = usernameValidation?.ok ? usernameValidation.display : null;
    const validUsernameNormalized = usernameValidation?.ok ? usernameValidation.normalized : null;
    const isUnchangedUsername =
        Boolean(profile.username) &&
        usernameInput.trim() === (profile.displayUsername ?? profile.username);
    const isSameLowercase =
        Boolean(profile.username) &&
        usernameValidation?.ok === true &&
        usernameValidation.normalized === profile.username?.toLowerCase();

    useEffect(() => {
        if (isOffline || isUnchangedUsername || !validUsernameDisplay || !validUsernameNormalized) {
            return;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            setCheckingUsername(true);
            try {
                const res = await trpcClient.profile.checkUsername.query({
                    username: validUsernameDisplay
                });
                if (cancelled) return;
                setUsernameCheckResult({
                    normalized: validUsernameNormalized,
                    available: res.available,
                    error: res.error
                });
            } catch {
                if (!cancelled) {
                    setUsernameCheckResult({
                        normalized: validUsernameNormalized,
                        available: null,
                        error: 'Unable to check availability.'
                    });
                }
            } finally {
                if (!cancelled) setCheckingUsername(false);
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [
        usernameInput,
        isOffline,
        isUnchangedUsername,
        validUsernameDisplay,
        validUsernameNormalized
    ]);

    const handleSaveUsername = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!usernameValidation?.ok) return;
        setSavingUsername(true);
        try {
            const res = await claimOrUpdateUsername(usernameValidation.display);
            if (res.ok) {
                toast.success(
                    profile.username
                        ? `Updated username to @${usernameValidation.display}`
                        : `Claimed @${usernameValidation.display}`
                );
            }
        } finally {
            setSavingUsername(false);
        }
    };

    const handleCopyProfileLink = async () => {
        if (!profile.username) return;
        const url =
            typeof window !== 'undefined'
                ? `${window.location.origin}/u/${profile.username}`
                : `https://www.cardledger.io/u/${profile.username}`;
        try {
            await navigator.clipboard.writeText(url);
            toast.success('Profile link copied');
        } catch {
            toast.error('Could not copy link');
        }
    };

    // ─── Section 2: Avatar (offline-first) ──────────────────────────────────
    const [avatarCardId, setAvatarCardId] = useState<string | null>(profile.avatarCardId);
    const [avatarCrop, setAvatarCrop] = useState<CardArtCrop>(
        profile.avatarCrop ?? DEFAULT_CARD_ART_CROP
    );
    const [savingAvatar, setSavingAvatar] = useState(false);

    const previewAvatarImageKey = avatarCardId ? (cardMap.get(avatarCardId)?.img ?? null) : null;

    const isAvatarDirty = useMemo(() => {
        if (avatarCardId !== profile.avatarCardId) return true;
        if (!avatarCardId) return false;
        const saved = profile.avatarCrop ?? DEFAULT_CARD_ART_CROP;
        return (
            avatarCrop.x !== saved.x ||
            avatarCrop.y !== saved.y ||
            avatarCrop.zoom !== saved.zoom ||
            (avatarCrop.rotate ?? 0) !== (saved.rotate ?? 0)
        );
    }, [avatarCardId, avatarCrop, profile.avatarCardId, profile.avatarCrop]);

    const handleSaveAvatar = async () => {
        if (!isAvatarDirty) return;
        setSavingAvatar(true);
        try {
            const outcome = await updateDisplay({
                avatarCardId,
                avatarCrop: avatarCardId ? avatarCrop : null
            });
            if (outcome === 'saved') {
                toast.success('Avatar saved');
            } else if (outcome === 'queued') {
                toast.success('Avatar saved locally — reconnect to sync');
            } else if (outcome === 'ignored') {
                toast.info('Your profile changed elsewhere — showing the latest version.');
            }
        } finally {
            setSavingAvatar(false);
        }
    };

    // ─── Section 3: Profile Info & Social Handles (offline-first) ───────────
    const [bio, setBio] = useState(profile.bio ?? '');
    const [socials, setSocials] = useState<Record<SocialPlatformKey, string>>({
        reddit: profile.socialHandles.reddit ?? '',
        discord: profile.socialHandles.discord ?? '',
        instagram: profile.socialHandles.instagram ?? '',
        x: profile.socialHandles.x ?? ''
    });
    const [savingInfo, setSavingInfo] = useState(false);

    const isInfoDirty = useMemo(() => {
        const nextBio = bio.trim() || null;
        const savedBio = profile.bio ?? null;
        if (nextBio !== savedBio) return true;
        return SOCIAL_PLATFORMS.some(
            (p) => (socials[p.key].trim() || null) !== (profile.socialHandles[p.key] ?? null)
        );
    }, [bio, socials, profile.bio, profile.socialHandles]);

    const handleSaveInfo = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isInfoDirty) return;
        setSavingInfo(true);
        try {
            const outcome = await updateDisplay({
                bio: bio.trim() || null,
                socialHandles: {
                    reddit: socials.reddit.trim() || null,
                    discord: socials.discord.trim() || null,
                    instagram: socials.instagram.trim() || null,
                    x: socials.x.trim() || null
                }
            });
            if (outcome === 'saved') {
                toast.success('Profile info saved');
            } else if (outcome === 'queued') {
                toast.success('Profile info saved locally — reconnect to sync');
            } else if (outcome === 'ignored') {
                toast.info('Your profile changed elsewhere — showing the latest version.');
            }
        } finally {
            setSavingInfo(false);
        }
    };

    // ─── Section 4: Privacy (online-only, local draft + Save button) ─────────
    const [isProfilePublicDraft, setIsProfilePublicDraft] = useState(profile.isProfilePublic);
    const [wishlistVisibilityDraft, setWishlistVisibilityDraft] = useState(
        profile.wishlistVisibility
    );
    const [tradeListVisibilityDraft, setTradeListVisibilityDraft] = useState(
        profile.tradeListVisibility
    );
    const [portfolioVisibilityDraft, setPortfolioVisibilityDraft] = useState(
        profile.portfolioVisibility
    );
    const [showPortfolioCostBasisDraft, setShowPortfolioCostBasisDraft] = useState(
        profile.showPortfolioCostBasis
    );
    const [savingPrivacy, setSavingPrivacy] = useState(false);

    const isPrivacyDirty =
        isProfilePublicDraft !== profile.isProfilePublic ||
        wishlistVisibilityDraft !== profile.wishlistVisibility ||
        tradeListVisibilityDraft !== profile.tradeListVisibility ||
        portfolioVisibilityDraft !== profile.portfolioVisibility ||
        showPortfolioCostBasisDraft !== profile.showPortfolioCostBasis;

    const resetPrivacyDrafts = () => {
        setIsProfilePublicDraft(profile.isProfilePublic);
        setWishlistVisibilityDraft(profile.wishlistVisibility);
        setTradeListVisibilityDraft(profile.tradeListVisibility);
        setPortfolioVisibilityDraft(profile.portfolioVisibility);
        setShowPortfolioCostBasisDraft(profile.showPortfolioCostBasis);
    };

    const handleSavePrivacy = async () => {
        if (isOffline || !isPrivacyDirty) return;
        setSavingPrivacy(true);
        try {
            const res = await updatePrivacy({
                isProfilePublic: isProfilePublicDraft,
                wishlistVisibility: wishlistVisibilityDraft,
                tradeListVisibility: tradeListVisibilityDraft,
                portfolioVisibility: portfolioVisibilityDraft,
                showPortfolioCostBasis: showPortfolioCostBasisDraft
            });
            if (res.ok) toast.success('Privacy settings saved');
        } finally {
            setSavingPrivacy(false);
        }
    };

    // ─── Section 5: Danger Zone / Account Deletion (online-only) ────────────
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [deletingAccount, setDeletingAccount] = useState(false);

    const deleteTargetIdentifier = profile.username ?? userEmail ?? '';
    const expectedDeletePhrase = `DELETE ${deleteTargetIdentifier}`.trim();

    const handleDeleteAccount = async () => {
        const trimmed = deleteConfirmText.trim();
        if (!deleteTargetIdentifier || trimmed !== expectedDeletePhrase || isOffline) return;
        setDeletingAccount(true);
        try {
            await trpcClient.profile.deleteAccount.mutate({ confirmation: trimmed });
            await clearLocalUserData();
            toast.success('Account deleted');
            window.location.href = '/';
        } catch (error: unknown) {
            const message =
                (error as { message?: string })?.message || 'Could not delete account.';
            toast.error(message);
            setDeletingAccount(false);
        }
    };

    const matchingUsernameCheck =
        validUsernameNormalized && usernameCheckResult?.normalized === validUsernameNormalized
            ? usernameCheckResult
            : null;
    const effectiveUsernameAvailable =
        isOffline || isUnchangedUsername || !validUsernameNormalized
            ? null
            : (matchingUsernameCheck?.available ?? null);
    const effectiveUsernameCheckError =
        isOffline || isUnchangedUsername || !validUsernameNormalized
            ? null
            : (matchingUsernameCheck?.error ?? null);

    return (
        <div className='mx-auto max-w-4xl space-y-6 px-4 py-8 lg:px-8'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <div>
                    <h1 className='text-2xl font-bold tracking-tight text-foreground'>Settings</h1>
                    <p className='text-sm text-muted-foreground'>
                        Manage your collector identity, avatar, bio, and privacy controls.
                    </p>
                </div>
                {profile.username && (
                    <div className='flex items-center gap-2'>
                        <Button type='button' variant='outline' size='sm' onClick={handleCopyProfileLink}>
                            <Copy className='mr-1.5 h-3.5 w-3.5' />
                            Copy link
                        </Button>
                        <Button asChild size='sm'>
                            <Link href={`/u/${profile.username}`}>
                                View profile
                                <ExternalLink className='ml-1.5 h-3.5 w-3.5' />
                            </Link>
                        </Button>
                    </div>
                )}
            </div>

            {isOffline && (
                <div className='flex items-center gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300'>
                    <WifiOff className='h-4 w-4 shrink-0' />
                    <span>
                        You&apos;re offline. Avatar, bio, and social handles save locally and sync
                        later. Username and privacy changes require a connection.
                    </span>
                </div>
            )}

            {/* Section 1: @username */}
            <section className='space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm'>
                <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div className='space-y-0.5'>
                        <h2 className='text-base font-semibold text-foreground'>
                            @username &amp; Link
                        </h2>
                        <p className='text-xs text-muted-foreground'>
                            Your personal CardLedger URL for profiles and shareable binders.
                        </p>
                    </div>
                    <SectionConnectivityBadge mode='online-only' isOffline={isOffline} />
                </div>

                {!profile.username && (
                    <div className='flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground'>
                        <AlertTriangle className='h-4 w-4 shrink-0 text-primary' />
                        <span>
                            Claim a <span className='font-semibold'>@username</span> to publish your
                            profile and public binder links.
                        </span>
                    </div>
                )}

                {profile.username && !cooldown.canChange && cooldown.nextAvailableAt && (
                    <div className='flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300'>
                        <AlertTriangle className='h-4 w-4 shrink-0' />
                        <span>
                            You can change your username again in{' '}
                            <span className='font-semibold'>
                                {cooldown.daysRemaining}{' '}
                                {cooldown.daysRemaining === 1 ? 'day' : 'days'}
                            </span>{' '}
                            ({cooldown.nextAvailableAt.toLocaleDateString()}).
                        </span>
                    </div>
                )}

                <form onSubmit={handleSaveUsername} className='space-y-3'>
                    <div className='space-y-1.5'>
                        <Label htmlFor='settings-username'>Username</Label>
                        <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
                            <div className='relative flex flex-1 items-center'>
                                <span className='pointer-events-none absolute left-3 text-sm text-muted-foreground'>
                                    @
                                </span>
                                <Input
                                    id='settings-username'
                                    value={usernameInput}
                                    onChange={(e) => setUsernameInput(e.target.value)}
                                    placeholder='your_handle'
                                    maxLength={20}
                                    disabled={isOffline || savingUsername}
                                    className='pl-7 pr-9'
                                />
                                <div className='absolute right-3 flex items-center'>
                                    {checkingUsername && (
                                        <Loader2 className='h-4 w-4 animate-spin text-muted-foreground' />
                                    )}
                                    {!checkingUsername && effectiveUsernameAvailable === true && (
                                        <Check className='h-4 w-4 text-emerald-500' />
                                    )}
                                    {!checkingUsername && effectiveUsernameAvailable === false && (
                                        <X className='h-4 w-4 text-red-600 dark:text-red-400' />
                                    )}
                                </div>
                            </div>
                            <Button
                                type='submit'
                                disabled={
                                    isOffline ||
                                    savingUsername ||
                                    checkingUsername ||
                                    isUnchangedUsername ||
                                    !usernameValidation?.ok ||
                                    (!isSameLowercase && effectiveUsernameAvailable !== true) ||
                                    (!isSameLowercase && Boolean(profile.username) && !cooldown.canChange)
                                }
                            >
                                {savingUsername && (
                                    <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                                )}
                                {profile.username ? 'Save username' : 'Claim username'}
                            </Button>
                        </div>

                        {usernameValidation && !usernameValidation.ok && (
                            <p className='text-xs text-red-600 dark:text-red-400'>{usernameValidation.error}</p>
                        )}
                        {usernameValidation?.ok &&
                            !isUnchangedUsername &&
                            !checkingUsername &&
                            effectiveUsernameCheckError && (
                                <p className='text-xs text-red-600 dark:text-red-400'>
                                    {effectiveUsernameCheckError}
                                </p>
                            )}
                        {profile.username &&
                            !isUnchangedUsername &&
                            !isSameLowercase &&
                            usernameValidation?.ok && (
                                <p className='text-xs text-amber-600 dark:text-amber-400'>
                                    Changing your username breaks existing links to /u/
                                    {profile.username} and starts a 30-day cooldown.
                                </p>
                            )}
                    </div>
                </form>
            </section>

            {/* Section 2: Avatar */}
            <section className='space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm'>
                <div className='flex flex-wrap items-center justify-between gap-3'>
                    <div className='flex items-center gap-3'>
                        <UserAvatar
                            name={profile.name}
                            username={profile.displayUsername ?? profile.username}
                            image={profile.image}
                            avatarCardId={avatarCardId}
                            avatarImageKey={previewAvatarImageKey}
                            avatarCrop={avatarCrop}
                            sizeClass='h-14 w-14'
                            sizes='112px'
                        />
                        <div className='space-y-0.5'>
                            <h2 className='text-base font-semibold text-foreground'>Avatar</h2>
                            <p className='text-xs text-muted-foreground'>
                                Use your OAuth photo or crop artwork from any Pokémon card.
                            </p>
                        </div>
                    </div>
                    <div className='flex items-center gap-2'>
                        <SectionConnectivityBadge mode='offline-ready' isOffline={isOffline} />
                        <Button
                            type='button'
                            size='sm'
                            disabled={!isAvatarDirty || savingAvatar}
                            onClick={() => void handleSaveAvatar()}
                        >
                            {savingAvatar && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                            Save avatar
                        </Button>
                    </div>
                </div>

                <CardArtCropEditor
                    cardId={avatarCardId}
                    crop={avatarCrop}
                    onChangeCardId={setAvatarCardId}
                    onChangeCrop={setAvatarCrop}
                    shape='circle'
                    groupLabel='Pokémon card-art avatar'
                    groupLabelId='settings-avatar-crop-label'
                    searchPlaceholder='Search card art for avatar…'
                    searchAriaLabel='Search card art for avatar'
                    setFilterAriaLabel='Filter avatar cards by set'
                    emptyHint='Currently using your OAuth account avatar. Search any card below to switch to card art.'
                    clearLabel='Use OAuth avatar'
                    selectAriaLabel={(cardName, setName) =>
                        `Select ${cardName} (${setName}) as avatar`
                    }
                />
            </section>

            {/* Section 3: Profile Info & Social Handles */}
            <section className='space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm'>
                <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div className='space-y-0.5'>
                        <h2 className='text-base font-semibold text-foreground'>
                            Profile Info &amp; Socials
                        </h2>
                        <p className='text-xs text-muted-foreground'>
                            Add a short bio and optional handles so traders can reach you off-site.
                        </p>
                    </div>
                    <SectionConnectivityBadge mode='offline-ready' isOffline={isOffline} />
                </div>

                <form onSubmit={handleSaveInfo} className='space-y-4'>
                    <div className='space-y-1.5'>
                        <div className='flex items-center justify-between'>
                            <Label htmlFor='settings-bio'>Bio</Label>
                            <span className='text-[11px] tabular-nums text-muted-foreground'>
                                {bio.length} / {MAX_BIO_LENGTH}
                            </span>
                        </div>
                        <textarea
                            id='settings-bio'
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            maxLength={MAX_BIO_LENGTH}
                            rows={3}
                            placeholder='Tell other collectors what you chase, trade, or collect…'
                            className='flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
                        />
                    </div>

                    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                        {SOCIAL_PLATFORMS.map((platform) => (
                            <div key={platform.key} className='space-y-1.5'>
                                <Label htmlFor={`social-${platform.key}`}>{platform.label}</Label>
                                <div className='relative flex items-center'>
                                    <span className='pointer-events-none absolute left-3 text-xs font-medium text-muted-foreground'>
                                        {platform.prefix}
                                    </span>
                                    <Input
                                        id={`social-${platform.key}`}
                                        value={socials[platform.key]}
                                        onChange={(e) =>
                                            setSocials((prev) => ({
                                                ...prev,
                                                [platform.key]: e.target.value
                                            }))
                                        }
                                        placeholder={platform.placeholder}
                                        className={platform.prefix === 'u/' ? 'pl-8' : 'pl-7'}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className='flex justify-end'>
                        <Button type='submit' size='sm' disabled={!isInfoDirty || savingInfo}>
                            {savingInfo && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                            Save profile info
                        </Button>
                    </div>
                </form>
            </section>

            {/* Section 4: Privacy & Visibility (online-only) */}
            <section className='space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm'>
                <div className='flex flex-wrap items-start justify-between gap-3'>
                    <div className='space-y-0.5'>
                        <div className='flex items-center gap-2'>
                            <Shield className='h-4 w-4 text-primary' aria-hidden='true' />
                            <h2 className='text-base font-semibold text-foreground'>
                                Privacy &amp; Visibility
                            </h2>
                        </div>
                        <p className='text-xs text-muted-foreground'>
                            Control what visitors can see on your profile. Slab cert numbers and
                            your email address are always private.
                        </p>
                    </div>
                    <SectionConnectivityBadge mode='online-only' isOffline={isOffline} />
                </div>

                {/* Default profile privacy */}
                <div className='flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between'>
                    <div className='space-y-0.5'>
                        <p className='text-sm font-medium text-foreground'>Account privacy</p>
                        <p className='text-xs text-muted-foreground'>
                            {isProfilePublicDraft
                                ? 'Your profile is visible to anyone with your link.'
                                : 'Your profile and every section below are hidden from visitors.'}
                        </p>
                    </div>
                    <div
                        role='group'
                        aria-label='Account privacy'
                        className='grid shrink-0 grid-cols-2 rounded-md border border-border bg-muted/40 p-0.5'
                    >
                        <button
                            type='button'
                            disabled={isOffline || savingPrivacy}
                            aria-pressed={isProfilePublicDraft}
                            onClick={() => setIsProfilePublicDraft(true)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                isProfilePublicDraft
                                    ? 'bg-card text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Globe className='h-3.5 w-3.5' />
                            Public
                        </button>
                        <button
                            type='button'
                            disabled={isOffline || savingPrivacy}
                            aria-pressed={!isProfilePublicDraft}
                            onClick={() => setIsProfilePublicDraft(false)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                !isProfilePublicDraft
                                    ? 'bg-card text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Lock className='h-3.5 w-3.5' />
                            Private
                        </button>
                    </div>
                </div>

                {!isProfilePublicDraft && (
                    <p className='text-xs text-muted-foreground'>
                        While your account is Private, section overrides below are saved for when
                        you switch back to Public.
                    </p>
                )}

                <div className='space-y-2.5'>
                    <VisibilityToggleGroup
                        label='Wishlist'
                        description='Controls your public Wishlist tab.'
                        value={wishlistVisibilityDraft}
                        disabled={isOffline || savingPrivacy}
                        muted={!isProfilePublicDraft}
                        onChange={setWishlistVisibilityDraft}
                    />
                    <VisibilityToggleGroup
                        label='For Trade / Sale'
                        description='Controls your active FT/FS haves section.'
                        value={tradeListVisibilityDraft}
                        disabled={isOffline || savingPrivacy}
                        muted={!isProfilePublicDraft}
                        onChange={setTradeListVisibilityDraft}
                    />
                    <VisibilityToggleGroup
                        label='Portfolio & Collection'
                        description='Shows market value summary, chart, and holdings table.'
                        value={portfolioVisibilityDraft}
                        disabled={isOffline || savingPrivacy}
                        muted={!isProfilePublicDraft}
                        onChange={setPortfolioVisibilityDraft}
                    />
                </div>

                {/* Spending / cost basis toggle */}
                <label
                    className={`flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border p-3 ${
                        !isProfilePublicDraft ||
                        portfolioVisibilityDraft === ProfileSectionVisibility.PRIVATE
                            ? 'opacity-60'
                            : ''
                    }`}
                >
                    <div className='space-y-0.5'>
                        <span className='block text-sm font-medium text-foreground'>
                            Show card spending &amp; cost basis
                        </span>
                        <span className='block text-xs text-muted-foreground'>
                            Off by default. When enabled, visitors viewing your Portfolio tab can
                            also see purchase prices, cost basis line, and profit/loss. Cert numbers
                            always remain hidden.
                        </span>
                    </div>
                    <input
                        type='checkbox'
                        checked={showPortfolioCostBasisDraft}
                        disabled={isOffline || savingPrivacy}
                        onChange={(e) => setShowPortfolioCostBasisDraft(e.target.checked)}
                        className='mt-0.5 h-4 w-4 shrink-0 accent-primary'
                    />
                </label>

                <div className='flex items-center justify-end gap-2 pt-1'>
                    {isPrivacyDirty && (
                        <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            disabled={savingPrivacy}
                            onClick={resetPrivacyDrafts}
                        >
                            Reset
                        </Button>
                    )}
                    <Button
                        type='button'
                        size='sm'
                        disabled={isOffline || !isPrivacyDirty || savingPrivacy}
                        onClick={() => void handleSavePrivacy()}
                    >
                        {savingPrivacy && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                        Save privacy settings
                    </Button>
                </div>
            </section>

            {/* Section 5: Danger Zone (online-only) */}
            <section className='space-y-4 rounded-xl border border-destructive/40 bg-card p-5 shadow-sm'>
                <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
                    <div className='space-y-0.5'>
                        <div className='flex flex-wrap items-center gap-2'>
                            <h2 className='text-base font-semibold text-red-600 dark:text-red-400'>Danger Zone</h2>
                            <SectionConnectivityBadge mode='online-only' isOffline={isOffline} />
                        </div>
                        <p className='text-xs text-muted-foreground'>
                            Permanently delete your account, collection, binders, wishlist, and
                            showcase. This action cannot be undone.
                        </p>
                    </div>
                    <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        disabled={isOffline}
                        onClick={() => {
                            setDeleteConfirmText('');
                            setDeleteDialogOpen(true);
                        }}
                        className='shrink-0 border-red-500/40 text-red-600 hover:bg-destructive hover:text-destructive-foreground dark:border-red-400/40 dark:text-red-400'
                    >
                        <Trash2 className='mr-1.5 h-3.5 w-3.5' aria-hidden='true' />
                        Delete account
                    </Button>
                </div>
                {isOffline && (
                    <p className='text-xs text-muted-foreground'>
                        Deleting your account requires an internet connection.
                    </p>
                )}
            </section>

            <AlertDialog
                open={deleteDialogOpen}
                onOpenChange={(open) => {
                    if (!deletingAccount) setDeleteDialogOpen(open);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete your CardLedger account?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This permanently deletes your profile, collection entries, custom
                            binders, wishlist items, and showcase pins. There is no recovery.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className='space-y-1.5'>
                        <Label htmlFor='delete-account-confirm'>
                            Type{' '}
                            <span className='font-mono font-semibold'>{expectedDeletePhrase}</span>{' '}
                            to confirm
                        </Label>
                        <Input
                            id='delete-account-confirm'
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder={expectedDeletePhrase}
                            autoComplete='off'
                            disabled={deletingAccount}
                        />
                    </div>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletingAccount}>Cancel</AlertDialogCancel>
                        <Button
                            type='button'
                            variant='destructive'
                            disabled={
                                isOffline ||
                                deletingAccount ||
                                !deleteTargetIdentifier ||
                                deleteConfirmText.trim() !== expectedDeletePhrase
                            }
                            onClick={() => void handleDeleteAccount()}
                        >
                            {deletingAccount && (
                                <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                            )}
                            Delete account permanently
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
