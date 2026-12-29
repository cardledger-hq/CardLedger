import { createAuthClient } from 'better-auth/react';
import { usernameClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
    // Always use same-origin in the browser so localhost, production, apex, and
    // Vercel preview deployments never trigger cross-origin CORS preflights.
    baseURL: typeof window !== 'undefined' ? window.location.origin : undefined,
    plugins: [usernameClient()]
});

// Do not export anything else!
