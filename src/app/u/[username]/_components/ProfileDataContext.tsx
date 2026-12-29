'use client';

import { createContext, useContext } from 'react';
import type { PublicProfileFull } from '@/src/services/profileService';

const ProfileDataContext = createContext<PublicProfileFull | null>(null);

export function ProfileDataProvider({
    data,
    children
}: {
    data: PublicProfileFull;
    children: React.ReactNode;
}) {
    return <ProfileDataContext.Provider value={data}>{children}</ProfileDataContext.Provider>;
}

export function useOptionalPublicProfileData(): PublicProfileFull | null {
    return useContext(ProfileDataContext);
}

export function usePublicProfileData(): PublicProfileFull {
    const data = useContext(ProfileDataContext);
    if (!data) {
        throw new Error('usePublicProfileData must be used inside ProfileDataProvider');
    }
    return data;
}
