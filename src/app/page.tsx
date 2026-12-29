import Image from 'next/image';
import { Button } from '@/src/components/ui/button';
import Link from 'next/link';
import { Metadata } from 'next';
import { HomeAuthButtons } from '../components/layout/HomeAuthButtons';
import { FadeInView } from '../components/layout/FadeInView';
import {
    Award,
    BarChart3,
    BookOpen,
    Bookmark,
    CheckCircle2,
    Search,
    Zap,
    ChartNoAxesCombined,
    ArrowRight
} from 'lucide-react';
import { HeroAssetInspector } from '../components/layout/HeroAssetInspector';
import { BinderSharingShowcase } from '../components/layout/BinderSharingShowcase';
import { SlabsWishlistShowcase } from '../components/layout/SlabsWishlistShowcase';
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
        'Track raw cards and graded slabs, build unlimited custom binders, manage wishlists, and share public profiles across 22,000+ Pokémon TCG cards.'
};

export default function Home() {
    return (
        <div className='flex flex-col'>
            {/* Hero Section */}
            <section className='relative flex flex-col items-center gap-6 overflow-hidden py-12 text-center md:py-12'>
                {/* Background image behind hero text */}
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
                <div className='container mx-auto flex flex-col items-center gap-5 px-4'>
                    <h1 className='max-w-[800px] text-4xl font-extrabold tracking-tight md:text-5xl lg:text-6xl'>
                        The operating system <br />
                        <span className='bg-gradient-to-b from-zinc-900 to-zinc-300 bg-clip-text text-transparent dark:from-white dark:to-zinc-400'>
                            for serious collectors.
                        </span>
                    </h1>

                    <p className='max-w-[560px] text-base text-muted-foreground md:text-lg'>
                        Automate daily pricing across 22,000+ cards, track raw and graded slabs,
                        build unlimited free binders, and share public links built for trading.
                    </p>

                    <div className='flex flex-col gap-3 sm:flex-row'>
                        <Button asChild size='lg' className='h-11 w-52 px-6 text-base'>
                            <Link href='/cards'>
                                Search Database <Search className='ml-2 h-4 w-4' />
                            </Link>
                        </Button>
                        <HomeAuthButtons />
                    </div>

                    <Link
                        href='/sets'
                        className='group mt-2 inline-flex items-center rounded-full border border-border bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground backdrop-blur-sm transition-all duration-150 hover:bg-muted/70'
                    >
                        Browse Expansion Sets
                        <ArrowRight className='ml-1 h-3 w-3 transition-transform group-hover:translate-x-1' />
                    </Link>
                </div>
            </section>

            {/* Interactive Inspector Section */}
            <section className='overflow-hidden'>
                <HeroAssetInspector />
            </section>

            {/* Section 1: Unlimited Custom Binders & Public Sharing (#148, #150, #151, #152) */}
            <section id='binders-sharing' className='border-y border-border bg-muted/30'>
                <div className='container mx-auto grid gap-8 px-4 py-16 lg:grid-cols-12 lg:items-center lg:gap-12'>
                    <div className='flex flex-col gap-5 lg:col-span-5'>
                        <div className='flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-orange-500/10 text-orange-600 dark:text-orange-400'>
                            <BookOpen className='h-5 w-5' />
                        </div>
                        <h2 className='text-2xl font-bold tracking-tight md:text-3xl'>
                            Unlimited binders.
                            <br />
                            <span className='text-muted-foreground'>Built to share.</span>
                        </h2>
                        <p className='max-w-[54ch] text-base text-muted-foreground'>
                            Organize master sets, trade lists, and favorite art in fixed-pocket
                            2×2, 3×3, and 4×3 spreads with zero folder caps. Publish any binder to
                            your @username profile with automatic social previews, 1-click Fork,
                            and Trade Match.
                        </p>
                        <ul className='grid list-none gap-2.5 pl-0'>
                            {[
                                'Unlimited free binders with custom pan, zoom, and rotate card covers',
                                'Faded chase slots track set completion and fulfill with one click',
                                'Public /u/username links with rich Discord & Reddit previews and Trade Match'
                            ].map((item) => (
                                <li
                                    key={item}
                                    className='my-0 flex items-start gap-2.5 text-sm md:text-base'
                                >
                                    <CheckCircle2 className='mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className='overflow-hidden rounded-xl border border-border bg-background shadow-lg lg:col-span-7'>
                        <BinderSharingShowcase />
                    </div>
                </div>
            </section>

            {/* Section 2: Graded Slabs, Wishlists & Trade Availability (#131, #149) */}
            <section
                id='slabs-wishlist'
                className='container mx-auto grid gap-8 px-4 py-16 lg:grid-cols-12 lg:items-center lg:gap-12'
            >
                <div className='flex flex-col gap-5 lg:col-span-5 lg:pl-4'>
                    <div className='flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-amber-500/10 text-amber-600 dark:text-amber-400'>
                        <Award className='h-5 w-5' />
                    </div>
                    <h2 className='text-2xl font-bold tracking-tight md:text-3xl'>
                        Track raw, graded, and what you&apos;re hunting.
                    </h2>
                    <p className='max-w-[54ch] text-base text-muted-foreground'>
                        Log PSA, BGS, CGC, SGC, and TAG slabs alongside raw near-mint copies with
                        cert numbers and custom estimates. Keep unowned wants in a dedicated
                        Wishlist so they never skew your portfolio value.
                    </p>
                    <div className='grid gap-3 pt-1'>
                        <div className='flex gap-3 rounded-lg border border-border p-3'>
                            <Award className='mt-0.5 h-4 w-4 shrink-0 text-amber-500' />
                            <div>
                                <h3 className='text-sm font-semibold'>Graded Slabs &amp; Comps</h3>
                                <p className='text-sm text-muted-foreground'>
                                    Store cert numbers privately, set custom slab valuations, and
                                    jump straight to eBay Sold comps.
                                </p>
                            </div>
                        </div>
                        <div className='flex gap-3 rounded-lg border border-border p-3'>
                            <Bookmark className='mt-0.5 h-4 w-4 shrink-0 text-sky-500' />
                            <div>
                                <h3 className='text-sm font-semibold'>
                                    Wishlists &amp; FT/FS Badges
                                </h3>
                                <p className='text-sm text-muted-foreground'>
                                    Tag wants as WTB or WTT, convert with one tap via &ldquo;Got
                                    It!&rdquo;, and mark owned copies For Trade or For Sale.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className='overflow-hidden rounded-xl border border-border bg-background shadow-lg lg:order-first lg:col-span-7'>
                    <SlabsWishlistShowcase />
                </div>
            </section>

            {/* Section 3: Catalog & Database */}
            <FadeInView>
                <section className='border-y border-border bg-muted/30'>
                    <div className='container mx-auto grid gap-8 px-4 py-16 md:grid-cols-2 md:items-center md:gap-12'>
                        <div className='flex flex-col gap-5'>
                            <div className='flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600'>
                                <Search className='h-5 w-5' />
                            </div>
                            <h2 className='text-2xl font-bold tracking-tight md:text-3xl'>
                                Every card in our database.
                                <br />
                                <span className='text-muted-foreground'>
                                    One click to your portfolio.
                                </span>
                            </h2>
                            <p className='text-base text-muted-foreground'>
                                22,000+ cards with daily market pricing. Search, filter, bookmark
                                to your wishlist, or add raw and graded copies without touching a
                                spreadsheet.
                            </p>
                            <ul className='grid list-none gap-2 pl-0'>
                                {[
                                    '22,000+ cards with daily market data',
                                    'One-tap add to collection or wishlist from any card',
                                    'Instant client-side filtering by set, type, artist, or rarity'
                                ].map((item) => (
                                    <li
                                        key={item}
                                        className='my-0 flex items-center gap-2 text-sm md:text-base'
                                    >
                                        <CheckCircle2 className='h-4 w-4 shrink-0 text-blue-600' />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className='relative overflow-hidden rounded-xl border border-border bg-background shadow-lg'>
                            <DatabaseShowcase />
                        </div>
                    </div>
                </section>
            </FadeInView>

            {/* Section 4: Portfolio Analytics */}
            <FadeInView>
                <section className='container mx-auto grid gap-8 px-4 py-16 md:grid-cols-2 md:items-center md:gap-12'>
                    <div className='flex flex-col gap-5 md:pl-10'>
                        <div className='flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-purple-500/10 text-purple-600'>
                            <ChartNoAxesCombined className='h-5 w-5' />
                        </div>
                        <h2 className='text-2xl font-bold tracking-tight md:text-3xl'>
                            Watch your portfolio grow.
                        </h2>
                        <p className='text-base text-muted-foreground'>
                            We pull market data daily so you know what your owned cards are worth
                            against cost basis—with wishlists and unowned chase slots kept strictly
                            separate.
                        </p>
                        <div className='grid gap-3 pt-2'>
                            <div className='flex gap-3 rounded-lg border border-border p-3'>
                                <Zap className='mt-0.5 h-4 w-4 shrink-0 text-yellow-500' />
                                <div>
                                    <h3 className='text-sm font-semibold'>Daily Market Sync</h3>
                                    <p className='text-sm text-muted-foreground'>
                                        Variant-level market prices update every 24 hours.
                                    </p>
                                </div>
                            </div>
                            <div className='flex gap-3 rounded-lg border border-border p-3'>
                                <BarChart3 className='mt-0.5 h-4 w-4 shrink-0 text-purple-500' />
                                <div>
                                    <h3 className='text-sm font-semibold'>Portfolio Analytics</h3>
                                    <p className='text-sm text-muted-foreground'>
                                        Visualize your collection&apos;s value and cost basis over
                                        time.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className='relative overflow-hidden rounded-xl border border-border bg-background shadow-lg md:order-first'>
                        <PortfolioShowcase />
                    </div>
                </section>
            </FadeInView>

            {/* Section 5: Offline & Sync */}
            <FadeInView>
                <section className='border-y border-border bg-muted/30'>
                    <div className='container mx-auto grid gap-8 px-4 py-16 md:grid-cols-2 md:items-center md:gap-12'>
                        <div className='flex flex-col gap-5'>
                            <div className='flex h-10 w-10 items-center justify-center rounded-lg bg-green-500/10 text-green-600'>
                                <CheckCircle2 className='h-5 w-5' />
                            </div>
                            <h2 className='text-2xl font-bold tracking-tight md:text-3xl'>
                                Flawless offline mode.
                                <br />
                                <span className='text-muted-foreground'>
                                    Built for the convention floor.
                                </span>
                            </h2>
                            <p className='text-base text-muted-foreground'>
                                Cell service dead at the card show? No problem. CardLedger is
                                engineered with a local-first architecture. Browse the entire
                                22,000+ card catalog, edit binders, and log trades completely
                                offline.
                            </p>
                            <ul className='grid list-none gap-2 pl-0'>
                                {[
                                    'Zero-latency local search and filtering',
                                    'Edit binders, wishlists, and copies offline; auto-sync when connected',
                                    'Real-time cross-device updates'
                                ].map((item) => (
                                    <li
                                        key={item}
                                        className='my-0 flex items-center gap-2 text-sm md:text-base'
                                    >
                                        <CheckCircle2 className='h-4 w-4 shrink-0 text-green-600' />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className='relative overflow-hidden rounded-xl border border-border bg-background shadow-lg'>
                            <SyncShowcase />
                        </div>
                    </div>
                </section>
            </FadeInView>

            {/* Section 6: Honest Open Roadmap (#168 typed config) */}
            <RoadmapSection />

            {/* Bottom CTA */}
            <section className='border-t border-border bg-muted/20'>
                <div className='container mx-auto flex flex-col items-center gap-6 px-4 py-16 text-center'>
                    <h2 className='text-2xl font-bold tracking-tight md:text-4xl'>
                        Ready to organize your collection?
                    </h2>
                    <p className='max-w-[500px] text-base text-muted-foreground md:text-lg'>
                        Start building free binders, tracking slabs, and sharing your trade list in
                        minutes.
                    </p>
                    <div className='flex flex-col gap-3 sm:flex-row'>
                        <Button asChild size='lg' className='h-11 px-8 text-base'>
                            <Link href='/cards'>Start Cataloging Now</Link>
                        </Button>
                        <HomeAuthButtons />
                    </div>
                </div>
            </section>
        </div>
    );
}