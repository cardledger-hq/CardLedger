import 'server-only';

import { cache } from 'react';
import { headers } from 'next/headers';
import { auth } from '@/src/lib/auth';
import {
    getPublicBinderForViewer,
    type PublicBinderData
} from '@/src/services/publicBinderService';

export const getRequestPublicBinder = cache(
    async (rawUsername: string, rawSlug: string): Promise<PublicBinderData | null> => {
        const session = await auth.api.getSession({
            headers: await headers()
        });
        return getPublicBinderForViewer(rawUsername, rawSlug, session?.user?.id ?? null);
    }
);
