import { describe, it, expect } from 'vitest';
import { isAdminUser, parseAdminEmails } from '@/src/lib/adminAuth';

describe('adminAuth', () => {
    it('parses comma, semicolon, and newline separated emails case-insensitively', () => {
        const set = parseAdminEmails(' Admin@CardLedger.io , ops@example.com;\nSECOND@Example.COM ');
        expect(Array.from(set)).toEqual([
            'admin@cardledger.io',
            'ops@example.com',
            'second@example.com'
        ]);
    });

    it('fails closed when ADMIN_EMAILS is missing or blank', () => {
        const verifiedUser = { email: 'viet@cardledger.io', emailVerified: true };
        expect(isAdminUser(verifiedUser, {})).toBe(false);
        expect(isAdminUser(verifiedUser, { ADMIN_EMAILS: '   ' })).toBe(false);
    });

    it('allows verified users whose normalized email is in ADMIN_EMAILS', () => {
        const env = { ADMIN_EMAILS: 'Viet@CardLedger.io, backup@example.com' };
        expect(
            isAdminUser({ email: 'viet@cardledger.io', emailVerified: true }, env)
        ).toBe(true);
        expect(
            isAdminUser({ email: '  BACKUP@EXAMPLE.COM ', emailVerified: true }, env)
        ).toBe(true);
    });

    it('rejects unverified emails, non-matching emails, and null users', () => {
        const env = { ADMIN_EMAILS: 'viet@cardledger.io' };
        expect(
            isAdminUser({ email: 'viet@cardledger.io', emailVerified: false }, env)
        ).toBe(false);
        expect(
            isAdminUser({ email: 'viet@cardledger.io', emailVerified: null }, env)
        ).toBe(false);
        expect(
            isAdminUser({ email: 'other@cardledger.io', emailVerified: true }, env)
        ).toBe(false);
        expect(isAdminUser(null, env)).toBe(false);
        expect(isAdminUser(undefined, env)).toBe(false);
    });
});
