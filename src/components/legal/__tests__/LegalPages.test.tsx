import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import PrivacyPolicyPage from '@/src/app/privacy/page';
import TermsOfServicePage from '@/src/app/terms/page';
import { Footer } from '@/src/components/layout/Footer';
import { config as middlewareConfig } from '@/src/middleware';
import { LEGAL_CONTACT_EMAIL, LEGAL_LAST_UPDATED } from '@/src/lib/legal';

afterEach(() => {
    cleanup();
});

describe('Legal pages & compliance (#170)', () => {
    it('renders Privacy Policy with CalOPPA/CCPA, privacy controls, deletion link, and contact email', () => {
        render(<PrivacyPolicyPage />);

        expect(screen.getByRole('heading', { level: 1, name: /Privacy Policy/i })).toBeTruthy();
        expect(screen.getAllByText(LEGAL_LAST_UPDATED).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Effective \/ Last updated/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(LEGAL_CONTACT_EMAIL).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Do Not Track/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Shine the Light/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/California Minors/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/CalOPPA/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/CCPA\/CPRA/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/certNumber/i).length).toBeGreaterThan(0);
        expect(screen.getAllByRole('link', { name: /Settings/i }).length).toBeGreaterThan(0);
    });

    it('renders Terms of Service with no-escrow, FTC affiliate, Pokémon non-affiliation, and California law', () => {
        render(<TermsOfServicePage />);

        expect(screen.getByRole('heading', { level: 1, name: /Terms of Service/i })).toBeTruthy();
        expect(
            screen.getAllByText(/No Escrow, Marketplace, or Trade Mediation/i).length
        ).toBeGreaterThan(0);
        expect(screen.getAllByText(/TCGplayer Affiliate Program/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Wizards of the Coast/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/State of California/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(LEGAL_CONTACT_EMAIL).length).toBeGreaterThan(0);
    });

    it('exposes conspicuous Privacy Policy and Terms of Service links in the global Footer', () => {
        render(<Footer />);

        const privacyLink = screen.getByRole('link', { name: /Privacy Policy/i });
        const termsLink = screen.getByRole('link', { name: /Terms of Service/i });
        expect(privacyLink.getAttribute('href')).toBe('/privacy');
        expect(termsLink.getAttribute('href')).toBe('/terms');
        expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL })).toBeTruthy();
    });

    it('keeps /privacy and /terms public outside auth middleware matchers', () => {
        const matchers = middlewareConfig.matcher;
        expect(matchers.some((pattern) => pattern.includes('privacy'))).toBe(false);
        expect(matchers.some((pattern) => pattern.includes('terms'))).toBe(false);
    });
});
