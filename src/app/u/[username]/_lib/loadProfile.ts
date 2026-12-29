import 'server-only';

import { cache } from 'react';
import { headers } from 'next/headers';
import { auth } from '@/src/lib/auth';
import {
    getPublicProfileForViewer,
    type PublicProfileData
} from '@/src/services/profileService';

/**
 * Per-request deduplicated loader so `layout.tsx` and the active child route
 * share a single session lookup and profile query.
 */
export const getRequestPublicProfile = cache(
    async (rawUsername: string): Promise<PublicProfileData | null> => {
        const session = await auth.api.getSession({
            headers: await headers()
        });
        return getPublicProfileForViewer(rawUsername, session?.user?.id ?? null);
    }
);
