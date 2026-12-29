import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDocument, type LegalTocItem } from '@/src/components/legal/LegalDocument';
import {
    LEGAL_CONTACT_EMAIL,
    LEGAL_JURISDICTION,
    LEGAL_LAST_UPDATED,
    LEGAL_OPERATOR_NAME,
    LEGAL_SERVICE_NAME,
    LEGAL_SITE_URL
} from '@/src/lib/legal';

export const ensureStatic = 'navigation';

export const metadata: Metadata = {
    title: 'Privacy Policy',
    description:
        'How CardLedger collects, uses, stores, and protects your account, collection, binder, and profile data, including California (CalOPPA & CCPA) privacy rights.',
    alternates: {
        canonical: `${LEGAL_SITE_URL}/privacy`
    }
};

const TOC: readonly LegalTocItem[] = [
    { id: 'who-we-are', label: 'Who We Are & Scope' },
    { id: 'information-we-collect', label: 'Information We Collect' },
    { id: 'how-we-use-information', label: 'How We Use Information' },
    { id: 'public-vs-private', label: 'Public vs. Private Controls' },
    { id: 'third-party-services', label: 'Third-Party Processors & Links' },
    { id: 'retention-and-deletion', label: 'Data Retention & Account Deletion' },
    { id: 'your-rights-california', label: 'Your Rights & California Disclosures' },
    { id: 'childrens-privacy', label: "Children's Privacy" },
    { id: 'security', label: 'Security' },
    { id: 'changes-and-contact', label: 'Changes & Contact' }
];

const SUMMARY_POINTS = [
    'We collect only the information needed to run your account, sync your Pokémon TCG collection, binders, wishlists, and optional public collector profile.',
    'We do not sell your personal information and do not share it with third-party ad networks for cross-context behavioral advertising.',
    'Your email address, password hash, and graded slab certification numbers (cert #) are always kept private. Card spending / cost basis is hidden from visitors by default.',
    'You control profile, binder, wishlist, trade list, and portfolio visibility in Settings, and you can permanently delete your entire account at any time in Settings.'
] as const;

export default function PrivacyPolicyPage() {
    return (
        <LegalDocument
            activeDoc='privacy'
            title='Privacy Policy'
            subtitle={`This Privacy Policy explains how ${LEGAL_SERVICE_NAME} collects, uses, stores, and protects personal information when you use our website and services.`}
            summaryTitle='At a Glance'
            summaryPoints={SUMMARY_POINTS}
            toc={TOC}
        >
            <section id='who-we-are'>
                <h2>1. Who We Are &amp; Scope</h2>
                <p>
                    {LEGAL_SERVICE_NAME} (&ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;)
                    is an independent trading card collection manager operated by{' '}
                    <strong>{LEGAL_OPERATOR_NAME}</strong> in {LEGAL_JURISDICTION}. This Privacy
                    Policy applies to{' '}
                    <a href={LEGAL_SITE_URL}>{LEGAL_SITE_URL.replace(/^https?:\/\//, '')}</a> and
                    any related {LEGAL_SERVICE_NAME} web applications, sync services, or future
                    mobile applications that link to this policy (collectively, the
                    &ldquo;Service&rdquo;).
                </p>
                <p>
                    By using the Service, you acknowledge the practices described in this Privacy
                    Policy. Please also review our <Link href='/terms'>Terms of Service</Link>.
                </p>
            </section>

            <section id='information-we-collect'>
                <h2>2. Information We Collect</h2>

                <h3>A. Account &amp; Authentication Information</h3>
                <ul>
                    <li>
                        <strong>Email &amp; Password Accounts:</strong> Your email address, optional
                        display name, chosen <code>@username</code>, and a securely hashed password
                        (we never store plaintext passwords).
                    </li>
                    <li>
                        <strong>Social Sign-In (Google &amp; Discord OAuth):</strong> When you sign
                        in with Google or Discord, we receive the basic profile information you
                        authorize from that provider — specifically your email address, display
                        name, profile picture URL, and provider account identifier — along with
                        OAuth session tokens used to authenticate your account.
                    </li>
                </ul>

                <h3>B. Collection, Binder, Wishlist &amp; Profile Data</h3>
                <ul>
                    <li>
                        <strong>Collection Entries:</strong> Cards you track, quantities, variants,
                        condition, graded slab details (grading company, grade, and optional
                        certification number), purchase price / cost basis, custom market value
                        overrides, acquisition dates, trade/sale availability badges, asking prices,
                        and personal notes.
                    </li>
                    <li>
                        <strong>Binders &amp; Wishlists:</strong> Custom binder titles, slugs,
                        descriptions, grid dimensions, colors, cover selections, pocket placements,
                        chase slots, and unowned wishlist items (including WTB/WTT intents and
                        optional price targets).
                    </li>
                    <li>
                        <strong>Collector Profile Settings:</strong> Your <code>@username</code>,
                        display name, optional bio, optional social handles (Reddit, Discord,
                        Instagram, X), Pokémon card-art avatar selection and crop settings, showcase
                        card pins, featured binder choice, and privacy preferences.
                    </li>
                </ul>

                <h3>C. Local Browser Storage &amp; Offline Cache</h3>
                <p>
                    {LEGAL_SERVICE_NAME} uses a local-first architecture so catalog browsing and
                    collection management stay fast and work offline. We store a local copy of
                    catalog indexes, card artwork caches, and your signed-in collection, binders,
                    wishlist, and profile preferences in your browser using{' '}
                    <strong>IndexedDB</strong>, <strong>localStorage</strong>, and our{' '}
                    <strong>Service Worker cache</strong>. Signing out clears your personal cached
                    account records from local browser storage.
                </p>

                <h3>D. Essential Cookies &amp; Operational Telemetry</h3>
                <ul>
                    <li>
                        <strong>Strictly Necessary Cookies:</strong> We use secure,{' '}
                        <code>httpOnly</code>, <code>SameSite=Lax</code> authentication cookies via
                        Better Auth to keep you signed in and protect against cross-site request
                        forgery (CSRF). We do not use third-party advertising cookies.
                    </li>
                    <li>
                        <strong>Aggregated Performance &amp; Usage Analytics:</strong> We use
                        cookieless aggregate traffic and Core Web Vitals analytics (Cloudflare Web
                        Analytics, Vercel Analytics, and Vercel Speed Insights) without third-party
                        ad-tracking cookies. For signed-in accounts, we also maintain a minimal
                        first-party active-day timestamp rollup (calendar date and last-active
                        timestamp only — no IP addresses, user agents, or clickstream logs) in our
                        database to measure aggregate active usage and retention, which is
                        permanently deleted if you delete your account.
                    </li>
                    <li>
                        <strong>Server &amp; Security Logs:</strong> Our hosting and sync
                        infrastructure temporarily records standard operational logs (such as IP
                        address, browser user agent, requested path, and error diagnostics) to
                        maintain reliability, enforce rate limits, and investigate abuse or outages.
                    </li>
                </ul>
            </section>

            <section id='how-we-use-information'>
                <h2>3. How We Use Information</h2>
                <p>We use the information we collect strictly to:</p>
                <ul>
                    <li>
                        Create, authenticate, and secure your {LEGAL_SERVICE_NAME} account (including
                        email verification and password reset flows).
                    </li>
                    <li>
                        Store, display, and synchronize your collection, binders, wishlists,
                        portfolio metrics, and profile settings across your devices.
                    </li>
                    <li>
                        Render public collector profile pages and public binders when you choose to
                        make them visible to others.
                    </li>
                    <li>
                        Send essential transactional emails (and, if you explicitly opt in to future
                        features like watchlist price alerts, the digests you request).
                    </li>
                    <li>
                        Monitor application health, fix bugs, enforce our{' '}
                        <Link href='/terms'>Terms of Service</Link>, prevent fraud or abuse, and
                        comply with applicable legal obligations.
                    </li>
                </ul>
            </section>

            <section id='public-vs-private'>
                <h2>4. Public vs. Private Controls</h2>
                <p>
                    You control what other visitors can see on your collector profile (
                    <code>/u/&lt;username&gt;</code>) directly from{' '}
                    <Link href='/settings'>Settings</Link>:
                </p>
                <ul>
                    <li>
                        <strong>Profile Visibility:</strong> Toggle your entire profile between{' '}
                        <strong>Public</strong> and <strong>Private</strong> at any time. Private
                        profiles hide your showcase, binders, trade list, wishlist, and portfolio
                        from visitors.
                    </li>
                    <li>
                        <strong>Per-Section &amp; Per-Binder Controls:</strong> Independently set
                        visibility for your Wishlist, For Trade / For Sale list, and Portfolio /
                        Collection, and choose <strong>Public</strong> or <strong>Private</strong>{' '}
                        (plus optional price hiding) for each individual binder.
                    </li>
                    <li>
                        <strong>Cost Basis Hidden by Default:</strong> Your purchase prices and
                        total spending (cost basis) are hidden from visitors by default and are only
                        displayed if you explicitly opt in under{' '}
                        <Link href='/settings'>Settings</Link>.
                    </li>
                    <li>
                        <strong>Always Private (Never Exposed Publicly):</strong> Your account
                        email address, password hash, OAuth tokens, and graded slab certification
                        numbers (<code>certNumber</code>) are never included in public profile pages
                        or public API responses.
                    </li>
                </ul>
            </section>

            <section id='third-party-services'>
                <h2>5. Third-Party Processors &amp; External Links</h2>
                <p>
                    We rely on trusted infrastructure and service providers to operate{' '}
                    {LEGAL_SERVICE_NAME}. Each provider processes only the data required for its
                    function:
                </p>
                <ul>
                    <li>
                        <strong>Google &amp; Discord (OAuth):</strong> Identity authentication when
                        you choose to sign in with a Google or Discord account.
                    </li>
                    <li>
                        <strong>Vercel:</strong> Web application hosting, edge CDN delivery, Vercel
                        Analytics, and Vercel Speed Insights.
                    </li>
                    <li>
                        <strong>Self-Hosted Database &amp; Sync Infrastructure (VPS):</strong>{' '}
                        PostgreSQL database hosting and real-time Server-Sent Events (SSE)
                        cross-device synchronization.
                    </li>
                    <li>
                        <strong>Cloudflare (R2 &amp; Web Analytics):</strong> Static catalog index
                        distribution, optimized card artwork CDN (<code>assets.cardledger.io</code>
                        ), and cookieless aggregate web traffic analytics.
                    </li>
                    <li>
                        <strong>Resend:</strong> Transactional email delivery for account
                        verification and password resets.
                    </li>
                    <li>
                        <strong>External Marketplace &amp; Affiliate Links:</strong> Card pages and
                        portfolios include outbound links to third-party marketplaces such as{' '}
                        <strong>TCGplayer</strong> (through which we participate in an affiliate
                        program) and <strong>eBay</strong> Sold listings. When you click an outbound
                        TCGplayer affiliate link, TCGplayer or its affiliate network may place a
                        referral cookie on their domain to attribute qualifying purchases. Once you
                        leave {LEGAL_SERVICE_NAME}, your interaction is governed by that third
                        party&apos;s own privacy policy.
                    </li>
                </ul>
                <p>
                    <strong>No Sale of Personal Information:</strong> We do not sell your personal
                    information to data brokers or third parties, and we do not share personal
                    information for cross-context behavioral advertising.
                </p>
            </section>

            <section id='retention-and-deletion'>
                <h2>6. Data Retention &amp; Account Deletion</h2>
                <p>
                    We retain your account and collector data for as long as your account remains
                    active so your collection stays available across sessions and devices.
                </p>
                <ul>
                    <li>
                        <strong>Self-Serve Permanent Account Deletion:</strong> You can delete your
                        account at any time from <Link href='/settings'>Settings</Link> (under{' '}
                        <em>Danger Zone → Delete Account</em>). Deleting your account immediately
                        and permanently removes your user record, active sessions, linked OAuth
                        connections, collection entries, binders, showcase pins, and wishlist items
                        from our live database.
                    </li>
                    <li>
                        <strong>Email Deletion Requests:</strong> If you are unable to access your
                        account, you may also request deletion by emailing{' '}
                        <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> from the
                        email address associated with your account.
                    </li>
                    <li>
                        <strong>Backups &amp; Logs:</strong> Residual copies in encrypted automated
                        database backups and short-lived operational server logs are overwritten on
                        a rolling schedule and are not restored into active user accounts.
                    </li>
                </ul>
            </section>

            <section id='your-rights-california'>
                <h2>7. Your Privacy Rights &amp; California Disclosures (CalOPPA &amp; CCPA/CPRA)</h2>
                <p>
                    Regardless of where you live, we respect your control over your personal data.
                    You can review and update your profile, privacy preferences, and collection
                    directly in the app, delete your account in <Link href='/settings'>Settings</Link>
                    , or contact <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>{' '}
                    to request access to, correction of, or deletion of your personal information.
                    Self-serve collection CSV export is also planned to make portability even
                    easier.
                </p>

                <h3>California Residents (CalOPPA &amp; CCPA/CPRA)</h3>
                <ul>
                    <li>
                        <strong>Categories Collected &amp; Disclosed:</strong> In the preceding 12
                        months, we have collected the categories of information described in Section
                        2 (identifiers such as email and username, user-generated collection/profile
                        content, and limited internet/operational telemetry) solely for the
                        operational purposes in Section 3 and disclosed them only to the service
                        providers listed in Section 5.
                    </li>
                    <li>
                        <strong>Right to Know, Correct &amp; Delete:</strong> California residents
                        may request access to specific pieces of personal information we hold,
                        correction of inaccurate personal information, or deletion of personal
                        information (also available self-serve in <Link href='/settings'>Settings</Link>
                        ).
                    </li>
                    <li>
                        <strong>No Sale / No Sharing &amp; Shine the Light:</strong> We do not sell
                        or share personal information as defined by the CCPA/CPRA, we do not
                        disclose personal information to third parties for their own direct
                        marketing purposes (California &ldquo;Shine the Light&rdquo; law), and we
                        will never discriminate against you (such as denying service or degrading
                        features) for exercising any privacy right.
                    </li>
                    <li>
                        <strong>
                            California &ldquo;Do Not Track&rdquo; &amp; Third-Party Tracking
                            (CalOPPA) Disclosures:
                        </strong>{' '}
                        {LEGAL_SERVICE_NAME} does not track users over time and across third-party
                        websites to provide targeted advertising, and therefore does not alter its
                        data collection practices in response to browser Do Not Track (DNT) signals.
                        We likewise do not permit third-party advertising networks to collect
                        personal information about your online activities across other websites
                        through {LEGAL_SERVICE_NAME}; however, if you sign in via Google or Discord
                        OAuth or follow outbound links (such as TCGplayer affiliate links or eBay),
                        those external services operate under their own privacy policies.
                    </li>
                    <li>
                        <strong>California Minors&apos; Content Removal:</strong> If you are a
                        California resident under 18 with a registered account, you may remove
                        public content you have posted (such as bio text, showcase selections, or
                        public binders) directly in the app or by emailing{' '}
                        <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> (note
                        that removal may not ensure complete elimination of copies cached elsewhere
                        on the internet).
                    </li>
                </ul>
            </section>

            <section id='childrens-privacy'>
                <h2>8. Children&apos;s Privacy</h2>
                <p>
                    {LEGAL_SERVICE_NAME} is not directed to children under the age of 13 (or the
                    minimum age required to consent to digital services in your jurisdiction), and
                    we do not knowingly collect personal information from children under 13. If you
                    believe a child under 13 has provided personal information to us, please contact{' '}
                    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> and we will
                    promptly delete the account and associated data.
                </p>
            </section>

            <section id='security'>
                <h2>9. Security</h2>
                <p>
                    We take reasonable technical and organizational measures to safeguard your
                    information, including HTTPS/TLS encryption in transit, cryptographic password
                    hashing, <code>httpOnly</code> session cookies, short-lived signed sync tokens,
                    and strict server-side separation of private fields from public profile queries.
                    However, no method of internet transmission or electronic storage is 100%
                    secure, and we cannot guarantee absolute security.
                </p>
            </section>

            <section id='changes-and-contact'>
                <h2>10. Changes to This Policy &amp; Contact</h2>
                <p>
                    We may update this Privacy Policy from time to time as we add features (such as
                    public binder sharing, data export, or mobile applications). When we make
                    changes, we will update the &ldquo;Last updated&rdquo; date at the top of this
                    page (currently <strong>{LEGAL_LAST_UPDATED}</strong>). For material changes, we
                    will make reasonable efforts to provide an in-app notice or email to active
                    account holders.
                </p>
                <p>
                    If you have any questions, privacy requests, or concerns, please contact{' '}
                    {LEGAL_OPERATOR_NAME} at{' '}
                    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
                </p>
            </section>
        </LegalDocument>
    );
}
