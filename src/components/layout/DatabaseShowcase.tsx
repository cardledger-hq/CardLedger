'use client';
import { useRef, useEffect, useState } from 'react';
import { PokemonCard } from '../cards/PokemonCard';

const STATS = [
    { value: '21,000+', label: 'Cards' },
    { value: '24hrs', label: 'Price updates' },
    { value: '1998', label: 'Earliest set' }
];

const SHOWCASE_CARDS = [
    {
        id: 'neo1-9',
        n: 'Lugia',
        img: 'cards/neo1-9',
        price: 482.24,
        rarity: 'Holo Rare',
        set: { name: 'Neo Genesis', printedTotal: 111 },
        num: '9',
        year: 2000
    },
    {
        id: 'ex8-102',
        n: 'Rayquaza ex',
        img: 'cards/ex8-102',
        price: 239.99,
        rarity: 'Rare Holo EX',
        set: { name: 'Deoxys', printedTotal: 108 },
        num: '102',
        year: 2005
    },
    {
        id: 'ex13-8',
        n: 'Gyarados δ',
        img: 'cards/ex13-8',
        price: 349.99,
        rarity: 'Rare Holo',
        set: { name: 'Holon Phantoms', printedTotal: 110 },
        num: '8',
        year: 2006
    },
    {
        id: 'smp-SM168',
        n: 'Pikachu & Zekrom GX',
        img: 'cards/smp-SM168',
        price: 153.75,
        rarity: 'Promo',
        set: { name: 'SM Black Star Promos', printedTotal: 248 },
        num: 'SM168',
        year: 2017
    },
    {
        id: 'swsh12pt5gg-GG69',
        n: 'Giratina VSTAR',
        img: 'cards/swsh12pt5gg-GG69',
        price: 192.43,
        rarity: 'Rare Secret',
        set: { name: 'Lost Origin', printedTotal: 70 },
        num: 'GG69',
        year: 2023
    },
    {
        id: 'me1-184',
        n: "Lillie's Determination",
        img: 'cards/me1-184',
        price: 72.87,
        rarity: 'Special Illustration Rare',
        set: { name: 'Mega Evolutions', printedTotal: 132 },
        num: '184',
        year: 2025
    }
] as any[];

const DATA_POINTS = [
    {
        label: 'Full card metadata',
        items: ['HP, Attacks, Abilities', 'Types & Weaknesses', 'Artist & Set Info']
    },
    {
        label: 'Complete pricing history',
        items: ['Daily market snapshots', 'Variant-level market prices', 'Historical price curves']
    },
    {
        label: 'Instant search & filter',
        items: ['By name, set, or artist', 'Type, rarity, year', 'Advanced combinations']
    }
];

export default function DatabaseShowcase() {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [scrollHeight, setScrollHeight] = useState(0);

    const scrollerCards = [...SHOWCASE_CARDS, ...SHOWCASE_CARDS, ...SHOWCASE_CARDS];

    useEffect(() => {
        if (scrollRef.current) {
            // Measure the height of one complete set
            const container = scrollRef.current;
            const firstCard = container.querySelector('[data-card-index="0"]');
            const lastCardOfFirstSet = container.querySelector(
                `[data-card-index="${SHOWCASE_CARDS.length - 1}"]`
            );

            if (firstCard && lastCardOfFirstSet) {
                const firstRect = firstCard.getBoundingClientRect();
                const lastRect = lastCardOfFirstSet.getBoundingClientRect();
                // Calculate total height of one set including the gap after the last card
                const oneSetHeight = lastRect.bottom - firstRect.top + 16; // 16px is gap-4 (1rem)
                setScrollHeight(oneSetHeight);
            }
        }
    }, []);

    return (
        <div className='relative flex h-[380px] w-full flex-col overflow-hidden bg-card'>
            {/* Quiet top metrics bar */}
            <div className='grid grid-cols-3 divide-x divide-border border-b border-border bg-muted/20'>
                {STATS.map((stat, i) => (
                    <div key={i} className='px-3 py-2.5 text-center'>
                        <div className='font-mono text-base font-bold text-foreground'>
                            {stat.value}
                        </div>
                        <div className='text-[11px] text-muted-foreground'>{stat.label}</div>
                    </div>
                ))}
            </div>

            <div className='grid min-h-0 flex-1 overflow-hidden md:grid-cols-[224px_1fr]'>
                {/* LEFT PANEL: Calm Card Stream */}
                <div className='relative hidden h-full overflow-hidden border-r border-border/70 bg-muted/10 md:block'>
                    <div className='pointer-events-none absolute inset-0 z-20 [mask-image:linear-gradient(to_bottom,transparent_0%,black_12%,black_88%,transparent_100%)]' />

                    <div className='absolute inset-0 flex justify-center py-3'>
                        <div
                            ref={scrollRef}
                            className='scroll-container flex w-[184px] flex-col gap-4'
                            style={
                                {
                                    '--scroll-height': `${scrollHeight}px`
                                } as React.CSSProperties
                            }
                        >
                            {scrollerCards.map((card, i) => (
                                <div key={`${card.id}-${i}`} data-card-index={i}>
                                    <PokemonCard card={card} priority={false} />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* RIGHT PANEL: Clean hairline-divided capabilities list */}
                <div className='flex flex-col justify-center divide-y divide-border/70 px-5 py-3'>
                    {DATA_POINTS.map((section, i) => (
                        <div key={i} className='py-3.5 first:pt-0 last:pb-0'>
                            <div className='text-sm font-semibold text-foreground'>
                                {section.label}
                            </div>
                            <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
                                {section.items.join(' · ')}
                            </p>
                        </div>
                    ))}
                </div>
            </div>

            <style jsx>{`
                .scroll-container {
                    animation: scroll-vertical 30s linear infinite;
                }

                .scroll-container:hover {
                    animation-play-state: paused;
                }

                @keyframes scroll-vertical {
                    0% {
                        transform: translateY(0);
                    }
                    100% {
                        transform: translateY(calc(-1 * var(--scroll-height, 0px)));
                    }
                }
            `}</style>
        </div>
    );
}
