import Image from 'next/image';
import { Button } from '@/src/components/ui/button';
import Link from 'next/link';
import { Metadata } from 'next';
import { HomeAuthButtons } from '../components/layout/HomeAuthButtons';
import { FadeInView } from '../components/layout/FadeInView';
import { CheckCircle2, Search, ArrowRight } from 'lucide-react';
import { HeroAssetInspector } from '../components/layout/HeroAssetInspector';
import { BinderSharingShowcase } from '../components/layout/BinderSharingShowcase';
import { WishlistTradeShowcase } from '../components/layout/WishlistTradeShowcase';
import { RoadmapSection } from '../components/layout/RoadmapSection';
import {
    PortfolioShowcase,
    DatabaseShowcase,
    SyncShowcase
} from '../components/layout/ShowcaseSections';

export const ensureStatic = 'navigation';

export const metadata: Metadata = {
    title: 'Your Pokémon TCG Collection Manager',
    description:
        'Organize unlimited free binders, separate wishlists from portfolio value, and track daily pricing across 22,000+ Pokémon TCG cards—even offline.'
};

export default function Home() {
    return (
        <div className='flex flex-col'>
            {/* Hero Section */}
            <section className='relative flex flex-col items-center gap-5 overflow-hidden pb-6 pt-10 text-center md:pb-8 md:pt-12'>
                <div className='pointer-events-none absolute inset-0 -z-10 overflow-hidden'>
                    <Image
                        src='/hero/dashboard-bg.avif'
                        alt=''
                        fill
                        unoptimized
                        sizes='100vw'
                        className='object-cover opacity-20 dark:opacity-15'
                    />
                    <div className='absolute inset-0 bg-gradient-to-b from-background via-background/80 to-background' />
                </div>
                <div className='mx-auto flex max-w-4xl flex-col items-center gap-4 px-4'>
                    <h1 className='max-w-[720px] text-4xl font-bold tracking-tight md:text-5xl'>
                        The operating system <br />
                        <span className='bg-gradient-to-b from-zinc-900 to-zinc-400 bg-clip-text text-transparent dark:from-white dark:to-zinc-400'>
                            for serious collectors.
                        </span>
                    </h1>

                    <p className='max-w-[520px] text-[15px] leading-relaxed text-muted-foreground md:text-base'>
                        Build unlimited free binders, track daily pricing across 22,000+ cards, and
                        keep your trade list ready—even offline on the convention floor.
                    </p>

                    <div className='flex flex-col gap-2.5 pt-1 sm:flex-row'>
                        <Button asChild size='lg' className='h-11 w-48 px-5 text-sm font-medium'>
                            <Link href='/cards'>
                                Search Database <Search className='ml-2 h-4 w-4' />
                            </Link>
                        </Button>
                        <HomeAuthButtons />
                    </div>

                    <Link
                        href='/sets'
                        className='group mt-1 inline-flex items-center rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground transition-colors hover:bg-muted/70'
                    >
                        Browse Expansion Sets
                        <ArrowRight className='ml-1 h-3 w-3 transition-transform group-hover:translate-x-1' />
                    </Link>
                </div>
            </section>

            {/* Interactive Inspector Section */}
            <section className='overflow-hidden pb-6 md:pb-10'>
                <HeroAssetInspector />
            </section>

            {/* Section 1: Unlimited Custom Binders & Sharing */}
            <section id='binders-sharing' className='border-y border-border bg-muted/25'>
                <div className='mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-12'>
                    <div className='flex flex-col gap-4 lg:col-span-5'>
                        <h2 className='text-2xl font-semibold tracking-tight md:text-[28px] md:leading-snug'>
                            Binders that work like the real thing.
                        </h2>
                        <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                            Whether you&apos;re chasing a master set, building a page of every
                            Pikachu or favorite artist, or packing a trade binder for a show—create
                            as many binders as you want with zero folder limits.
                        </p>
                        <ul className='grid list-none gap-2.5 pl-0 pt-1'>
                            {[
                                'Unlimited 2×2, 3×3, and 4×3 binders—no paywalled folder caps',
                                'Faded chase slots show missing cards at a glance and fulfill in one tap',
                                'Share a clean binder link instead of snapping photos of physical pages'
                            ].map((item) => (
                                <li
                                    key={item}
                                    className='my-0 flex items-start gap-2.5 text-sm text-foreground/90'
                                >
                                    <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className='lg:col-span-7'>
                        <BinderSharingShowcase />
                    </div>
                </div>
            </section>

            {/* Section 2: Wishlists & Trade Availability */}
            <section id='wishlist-trade' className='bg-background'>
                <div className='mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-12'>
                    <div className='flex flex-col gap-4 lg:col-span-5'>
                        <h2 className='text-2xl font-semibold tracking-tight md:text-[28px] md:leading-snug'>
                            Keep your hunt list separate from your portfolio.
                        </h2>
                        <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                            Track cards you want to buy or trade for without distorting your
                            collection total—and flag duplicates you&apos;re ready to move with
                            asking prices attached.
                        </p>
                        <ul className='grid list-none gap-2.5 pl-0 pt-1'>
                            {[
                                'Dedicated WTB / WTT wishlist with $0 impact on portfolio value',
                                'One-tap "Got it!" moves a hunted card straight into your collection',
                                'Tag owned duplicates For Trade or For Sale for shows and trade threads'
                            ].map((item) => (
                                <li
                                    key={item}
                                    className='my-0 flex items-start gap-2.5 text-sm text-foreground/90'
                                >
                                    <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className='lg:order-first lg:col-span-7'>
                        <WishlistTradeShowcase />
                    </div>
                </div>
            </section>

            {/* Section 3: Catalog & Database */}
            <FadeInView>
                <section className='border-y border-border bg-muted/25'>
                    <div className='mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-12'>
                        <div className='flex flex-col gap-4 lg:col-span-5'>
                            <h2 className='text-2xl font-semibold tracking-tight md:text-[28px] md:leading-snug'>
                                Every card indexed. One click to track.
                            </h2>
                            <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                                Search 22,000+ cards with daily market pricing. Filter instantly by
                                set, artist, rarity, or type and add to your collection or wishlist
                                without touching a spreadsheet.
                            </p>
                            <ul className='grid list-none gap-2.5 pl-0 pt-1'>
                                {[
                                    '22,000+ cards with daily variant-level pricing',
                                    'One-tap add to collection or wishlist from any card',
                                    'Instant client-side filtering across every expansion'
                                ].map((item) => (
                                    <li
                                        key={item}
                                        className='my-0 flex items-start gap-2.5 text-sm text-foreground/90'
                                    >
                                        <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className='overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:col-span-7'>
                            <DatabaseShowcase />
                        </div>
                    </div>
                </section>
            </FadeInView>

            {/* Section 4: Portfolio Analytics */}
            <FadeInView>
                <section className='bg-background'>
                    <div className='mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-12'>
                        <div className='flex flex-col gap-4 lg:col-span-5'>
                            <h2 className='text-2xl font-semibold tracking-tight md:text-[28px] md:leading-snug'>
                                Watch your collection against cost basis.
                            </h2>
                            <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                                Daily market snapshots track what your owned cards are worth over
                                time—while wishlists and unowned chase slots stay strictly out of
                                the curve.
                            </p>
                            <ul className='grid list-none gap-2.5 pl-0 pt-1'>
                                {[
                                    'Variant-level market prices updated every 24 hours',
                                    'Historical value plotted directly against what you paid',
                                    'Multi-currency display with private cost basis'
                                ].map((item) => (
                                    <li
                                        key={item}
                                        className='my-0 flex items-start gap-2.5 text-sm text-foreground/90'
                                    >
                                        <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className='overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:order-first lg:col-span-7'>
                            <PortfolioShowcase />
                        </div>
                    </div>
                </section>
            </FadeInView>

            {/* Section 5: Offline & Sync */}
            <FadeInView>
                <section className='border-y border-border bg-muted/25'>
                    <div className='mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-12'>
                        <div className='flex flex-col gap-4 lg:col-span-5'>
                            <h2 className='text-2xl font-semibold tracking-tight md:text-[28px] md:leading-snug'>
                                Local-first offline mode for card shows.
                            </h2>
                            <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                                No cell service on the convention floor? Browse the full 22,000+
                                card catalog, rearrange binders, and log pickups offline—everything
                                syncs automatically once you reconnect.
                            </p>
                            <ul className='grid list-none gap-2.5 pl-0 pt-1'>
                                {[
                                    'Zero-latency local search and filtering in airplane mode',
                                    'Edits queue locally and flush automatically on reconnect',
                                    'Real-time cross-device sync across phone and desktop'
                                ].map((item) => (
                                    <li
                                        key={item}
                                        className='my-0 flex items-start gap-2.5 text-sm text-foreground/90'
                                    >
                                        <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className='overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:col-span-7'>
                            <SyncShowcase />
                        </div>
                    </div>
                </section>
            </FadeInView>

            {/* Section 6: Honest Open Roadmap (#168 typed config) */}
            <RoadmapSection />

            {/* Bottom CTA */}
            <section className='border-t border-border bg-muted/25'>
                <div className='mx-auto flex max-w-3xl flex-col items-center gap-5 px-4 py-14 text-center sm:px-6 md:py-20'>
                    <h2 className='text-2xl font-semibold tracking-tight md:text-3xl'>
                        Ready to organize your collection?
                    </h2>
                    <p className='max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground'>
                        Build unlimited free binders, keep your hunt list straight, and share clean
                        links in minutes.
                    </p>
                    <div className='flex flex-col gap-2.5 sm:flex-row'>
                        <Button asChild size='lg' className='h-11 px-7 text-sm font-medium'>
                            <Link href='/cards'>Start Cataloging Now</Link>
                        </Button>
                        <HomeAuthButtons />
                    </div>
                </div>
            </section>
        </div>
    );
}