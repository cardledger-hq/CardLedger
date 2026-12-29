export interface AdminAuthEnv {
    ADMIN_EMAILS?: string;
    [key: string]: string | undefined;
}

export interface AdminCandidateUser {
    email?: string | null;
    emailVerified?: boolean | null;
}

/**
 * Parses a comma/semicolon/newline-separated allowlist of admin emails.
 */
export function parseAdminEmails(raw: string | undefined): Set<string> {
    if (!raw) return new Set();
    return new Set(
        raw
            .split(/[,;\n]+/)
            .map((entry) => entry.trim().toLowerCase())
            .filter(Boolean)
    );
}

/**
 * Fail-closed admin check against server-only `ADMIN_EMAILS`.
 * Requires a verified email address so unverified signups can never match.
 */
export function isAdminUser(
    user: AdminCandidateUser | null | undefined,
    env: AdminAuthEnv = process.env
): boolean {
    if (!user?.email || user.emailVerified !== true) {
        return false;
    }

    const allowlist = parseAdminEmails(env.ADMIN_EMAILS);
    if (allowlist.size === 0) {
        return false;
    }

    return allowlist.has(user.email.trim().toLowerCase());
}
