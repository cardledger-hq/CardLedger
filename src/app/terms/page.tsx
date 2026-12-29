import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDocument, type LegalTocItem } from '@/src/components/legal/LegalDocument';
import {
    LEGAL_CONTACT_EMAIL,
    LEGAL_LAST_UPDATED,
    LEGAL_OPERATOR_NAME,
    LEGAL_SERVICE_NAME,
    LEGAL_SITE_URL
} from '@/src/lib/legal';

export const ensureStatic = 'navigation';

export const metadata: Metadata = {
    title: 'Terms of Service',
    description:
        'Terms governing your use of CardLedger, including acceptable use, external trade disclaimers, affiliate disclosures, Pokémon TCG non-affiliation, and California governing law.',
    alternates: {
        canonical: `${LEGAL_SITE_URL}/terms`
    }
};

const TOC: readonly LegalTocItem[] = [
    { id: 'acceptance-and-eligibility', label: 'Acceptance & Eligibility' },
    { id: 'accounts-and-acceptable-use', label: 'Accounts, Usernames & Acceptable Use' },
    { id: 'user-content', label: 'Your Content & Permissions' },
    { id: 'no-escrow-external-trades', label: 'No Escrow / External Trade Disclaimer' },
    { id: 'market-data-disclaimer', label: 'Market Price Data Disclaimer' },
    { id: 'affiliate-disclosure', label: 'FTC Affiliate & External Links Disclosure' },
    { id: 'intellectual-property', label: 'Intellectual Property & Pokémon Notice' },
    { id: 'availability-and-termination', label: 'Service Changes & Termination' },
    { id: 'disclaimers-and-liability', label: 'Warranties & Limitation of Liability' },
    { id: 'governing-law-and-contact', label: 'Governing Law, Changes & Contact' }
];

const SUMMARY_POINTS = [
    'CardLedger is a collection-tracking, binder, wishlist, and showcase tool only — we never process payments, hold escrow, authenticate cards, or mediate trades.',
    'Market prices and portfolio valuations are third-party estimates for informational use only, not financial, investment, tax, or appraisal advice.',
    'Links to TCGplayer are affiliate links from which CardLedger may earn a commission on qualifying purchases at no extra cost to you.',
    'CardLedger is an independent project operated by Viet Le in California and is not affiliated with or endorsed by The Pokémon Company, Nintendo, Game Freak, Creatures, or Wizards of the Coast.'
] as const;

export default function TermsOfServicePage() {
    return (
        <LegalDocument
            activeDoc='terms'
            title='Terms of Service'
            subtitle={`These Terms of Service govern your access to and use of ${LEGAL_SERVICE_NAME}, operated by ${LEGAL_OPERATOR_NAME}.`}
            summaryTitle='Key Highlights'
            summaryPoints={SUMMARY_POINTS}
            toc={TOC}
        >
            <section id='acceptance-and-eligibility'>
                <h2>1. Acceptance of Terms &amp; Eligibility</h2>
                <p>
                    By accessing or using {LEGAL_SERVICE_NAME} (
                    <a href={LEGAL_SITE_URL}>{LEGAL_SITE_URL.replace(/^https?:\/\//, '')}</a>) or
                    creating an account, you agree to be bound by these Terms of Service
                    (&ldquo;Terms&rdquo;) and our <Link href='/privacy'>Privacy Policy</Link>. If
                    you do not agree to these Terms, do not use the Service.
                </p>
                <p>
                    You must be at least 13 years old (or the minimum age required to form a binding
                    agreement or consent to digital services in your jurisdiction) to create an
                    account. If you are under 18, you represent that you have permission from a
                    parent or legal guardian to use the Service.
                </p>
            </section>

            <section id='accounts-and-acceptable-use'>
                <h2>2. Accounts, Usernames &amp; Acceptable Use</h2>
                <p>
                    You are responsible for maintaining the security of your login credentials (or
                    linked Google/Discord account) and for all activity that occurs under your
                    account.
                </p>
                <p>
                    When creating or updating user-generated content — including your{' '}
                    <code>@username</code>, display name, bio, social handles, binder names,
                    descriptions, and card notes — you agree <strong>not</strong> to:
                </p>
                <ul>
                    <li>
                        Post unlawful, harassing, hateful, defamatory, sexually explicit, deceptive,
                        or infringing content.
                    </li>
                    <li>
                        Impersonate any other person, collector, shop, creator, or brand, or squat
                        on or hoard usernames in bad faith.
                    </li>
                    <li>
                        Attempt to scrape, bulk-harvest, reverse-engineer, overload, probe, or
                        bypass authentication, rate limits, or privacy boundaries of the Service.
                    </li>
                    <li>
                        Use the Service to distribute malware, phishing links, spam, or fraudulent
                        trade/sale listings.
                    </li>
                </ul>
                <p>
                    We reserve the right to remove violating content, reclaim impersonated,
                    squatted, or offensive usernames, and suspend or terminate accounts that violate
                    these Terms or threaten the safety or integrity of the Service.
                </p>
            </section>

            <section id='user-content'>
                <h2>3. Your Content &amp; Permissions</h2>
                <p>
                    You retain ownership of the collection records, notes, binder layouts, and
                    profile text you enter into {LEGAL_SERVICE_NAME} (&ldquo;User Content&rdquo;).
                    To operate the Service, you grant {LEGAL_SERVICE_NAME} a limited, non-exclusive,
                    worldwide, royalty-free license to host, store, back up, synchronize across your
                    devices, and — solely for items you mark as Public — publicly display your User
                    Content. This license ends when you delete the content or permanently delete
                    your account, except for brief persistence in rolling backups.
                </p>
            </section>

            <section id='no-escrow-external-trades'>
                <h2>4. No Escrow, Marketplace, or Trade Mediation</h2>
                <p>
                    <strong>
                        {LEGAL_SERVICE_NAME} is a collection-tracking and showcase utility only.
                    </strong>{' '}
                    Status badges such as <code>For Trade</code>, <code>For Sale</code>,{' '}
                    <code>Want to Buy</code>, and <code>Want to Trade</code>, optional asking
                    prices, trade notes, and external social links exist strictly for personal
                    organization and sharing your inventory with others.
                </p>
                <ul>
                    <li>
                        We do <strong>not</strong> process payments, hold funds or cards in escrow,
                        verify card authenticity or condition, ship goods, or guarantee the
                        performance of any collector.
                    </li>
                    <li>
                        Any trade, purchase, or sale arranged off-platform (for example via Reddit,
                        Discord, Instagram, X, or in person) is strictly between you and the other
                        party and is conducted entirely at your own risk.
                    </li>
                    <li>
                        {LEGAL_SERVICE_NAME} is not a party to any external transaction and has no
                        obligation to mediate or resolve disputes between users.
                    </li>
                </ul>
            </section>

            <section id='market-data-disclaimer'>
                <h2>5. Market Price Data Disclaimer</h2>
                <p>
                    Card market prices, historical price charts, and portfolio valuations displayed
                    on {LEGAL_SERVICE_NAME} are informational estimates compiled from third-party
                    market sources and periodic snapshots. Prices may be delayed, incomplete,
                    inaccurate, or differ significantly from realized sales for specific conditions,
                    variants, or graded slabs. Nothing on {LEGAL_SERVICE_NAME} constitutes
                    financial, investment, tax, insurance, or professional appraisal advice.
                </p>
            </section>

            <section id='affiliate-disclosure'>
                <h2>6. FTC Affiliate &amp; External Links Disclosure</h2>
                <p>
                    In accordance with Federal Trade Commission (FTC) guidelines, please note that{' '}
                    {LEGAL_SERVICE_NAME} participates in affiliate marketing programs, including the{' '}
                    <strong>TCGplayer Affiliate Program</strong> (and may participate in similar
                    marketplace affiliate programs such as eBay Partner Network in the future). When
                    you click certain outbound marketplace links on {LEGAL_SERVICE_NAME} and make a
                    qualifying purchase, we may earn an affiliate commission at no additional cost
                    to you.
                </p>
                <p>
                    Links to third-party sites (such as TCGplayer, eBay Sold listings, or external
                    social profiles) are provided for convenience only. We do not control and are
                    not responsible for the content, availability, pricing, or practices of
                    third-party websites.
                </p>
            </section>

            <section id='intellectual-property'>
                <h2>7. Intellectual Property &amp; Pokémon Non-Affiliation</h2>
                <p>
                    The {LEGAL_SERVICE_NAME} software, interface design, original copy, and branding
                    are owned by {LEGAL_OPERATOR_NAME} and protected by applicable intellectual
                    property laws.
                </p>
                <p>
                    <strong>Pokémon TCG Copyright &amp; Non-Affiliation Notice:</strong> The literal
                    and graphical information presented on this website about the Pokémon Trading
                    Card Game — including card images, card text, set names, symbols, and trademarks
                    — is copyright The Pokémon Company (Pokémon), Nintendo, Game Freak, Creatures,
                    and/or Wizards of the Coast. {LEGAL_SERVICE_NAME} is an independent project and
                    is <strong>not</strong> produced by, endorsed by, supported by, or affiliated
                    with The Pokémon Company, Nintendo, Game Freak, Creatures, or Wizards of the
                    Coast.
                </p>
            </section>

            <section id='availability-and-termination'>
                <h2>8. Service Availability, Changes &amp; Termination</h2>
                <p>
                    We continually improve {LEGAL_SERVICE_NAME} and may add, change, or discontinue
                    features at any time. While we aim for high availability and local-first
                    resilience, we do not guarantee uninterrupted or error-free operation.
                </p>
                <p>
                    You may stop using {LEGAL_SERVICE_NAME} and permanently delete your account at
                    any time in <Link href='/settings'>Settings</Link>. We may suspend or terminate
                    access if you violate these Terms or if required by law.
                </p>
            </section>

            <section id='disclaimers-and-liability'>
                <h2>9. Disclaimer of Warranties &amp; Limitation of Liability</h2>
                <p>
                    TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICE IS PROVIDED ON AN{' '}
                    <strong>&ldquo;AS IS&rdquo;</strong> AND{' '}
                    <strong>&ldquo;AS AVAILABLE&rdquo;</strong> BASIS WITHOUT WARRANTIES OF ANY
                    KIND, WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING IMPLIED WARRANTIES OF
                    MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY, AND
                    NON-INFRINGEMENT.
                </p>
                <p>
                    TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, {LEGAL_OPERATOR_NAME.toUpperCase()}{' '}
                    AND {LEGAL_SERVICE_NAME.toUpperCase()} SHALL NOT BE LIABLE FOR ANY INDIRECT,
                    INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF DATA,
                    CARDS, PROFITS, OR REVENUE ARISING OUT OF OR RELATED TO YOUR USE OF THE SERVICE
                    OR ANY EXTERNAL TRADE OR PURCHASE. IN NO EVENT SHALL OUR TOTAL AGGREGATE
                    LIABILITY EXCEED THE GREATER OF (A) THE AMOUNT YOU PAID TO USE THE SERVICE IN
                    THE 12 MONTHS PRECEDING THE CLAIM OR (B) ONE HUNDRED U.S. DOLLARS ($100). SOME
                    JURISDICTIONS (INCLUDING CERTAIN CALIFORNIA CONSUMER PROTECTIONS) DO NOT ALLOW
                    THE EXCLUSION OF CERTAIN WARRANTIES OR LIMITATIONS OF LIABILITY, SO SOME OF THE
                    ABOVE MAY NOT APPLY TO YOU.
                </p>
            </section>

            <section id='governing-law-and-contact'>
                <h2>10. Governing Law, Changes &amp; Contact</h2>
                <p>
                    These Terms are governed by and construed in accordance with the laws of the{' '}
                    <strong>State of California</strong>, United States, without regard to its
                    conflict-of-law principles.
                </p>
                <p>
                    We may update these Terms periodically by posting revised terms on this page and
                    updating the &ldquo;Last updated&rdquo; date (currently{' '}
                    <strong>{LEGAL_LAST_UPDATED}</strong>). Your continued use of the Service after
                    changes take effect constitutes acceptance of the updated Terms.
                </p>
                <p>
                    Questions or notices regarding these Terms may be sent to{' '}
                    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
                </p>
            </section>
        </LegalDocument>
    );
}
