import Link from 'next/link';
import { Calendar, FileText, Mail, ShieldCheck } from 'lucide-react';
import { LEGAL_CONTACT_EMAIL, LEGAL_LAST_UPDATED, LEGAL_OPERATOR_NAME } from '@/src/lib/legal';

export interface LegalTocItem {
    id: string;
    label: string;
}

export interface LegalDocumentProps {
    activeDoc: 'privacy' | 'terms';
    title: string;
    subtitle: string;
    summaryTitle: string;
    summaryPoints: readonly string[];
    toc: readonly LegalTocItem[];
    children: React.ReactNode;
}

export function LegalDocument({
    activeDoc,
    title,
    subtitle,
    summaryTitle,
    summaryPoints,
    toc,
    children
}: LegalDocumentProps) {
    return (
        <main className='mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-14'>
            {/* Top document header & switcher */}
            <header className='space-y-4 border-b border-border pb-6'>
                <div className='flex flex-wrap items-center justify-between gap-3'>
                    <nav
                        aria-label='Legal documents'
                        className='inline-flex items-center rounded-lg border border-border bg-muted/40 p-1 text-xs font-medium'
                    >
                        <Link
                            href='/privacy'
                            aria-current={activeDoc === 'privacy' ? 'page' : undefined}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
                                activeDoc === 'privacy'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <ShieldCheck className='h-3.5 w-3.5' aria-hidden='true' />
                            Privacy Policy
                        </Link>
                        <Link
                            href='/terms'
                            aria-current={activeDoc === 'terms' ? 'page' : undefined}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
                                activeDoc === 'terms'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <FileText className='h-3.5 w-3.5' aria-hidden='true' />
                            Terms of Service
                        </Link>
                    </nav>

                    <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
                        <Calendar className='h-3.5 w-3.5' aria-hidden='true' />
                        Effective / Last updated:{' '}
                        <strong className='font-medium text-foreground'>{LEGAL_LAST_UPDATED}</strong>
                    </span>
                </div>

                <div className='space-y-2'>
                    <h1 className='text-3xl font-bold tracking-tight text-foreground sm:text-4xl'>
                        {title}
                    </h1>
                    <p className='text-sm leading-relaxed text-muted-foreground sm:text-base'>
                        {subtitle}
                    </p>
                </div>
            </header>

            {/* Plain-English Summary Callout */}
            <section
                aria-label={summaryTitle}
                className='my-6 rounded-xl border border-border bg-card p-5 shadow-sm'
            >
                <h2 className='text-sm font-semibold uppercase tracking-wider text-foreground'>
                    {summaryTitle}
                </h2>
                <ul className='mt-3 space-y-2 pl-5 text-sm text-muted-foreground'>
                    {summaryPoints.map((point) => (
                        <li key={point} className='leading-relaxed'>
                            {point}
                        </li>
                    ))}
                </ul>
            </section>

            {/* Quick Section Jump List */}
            {toc.length > 0 && (
                <nav
                    aria-label='Table of contents'
                    className='mb-8 rounded-xl border border-border/70 bg-muted/25 px-5 py-4'
                >
                    <p className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                        Contents
                    </p>
                    <ol className='mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2'>
                        {toc.map((item, idx) => (
                            <li key={item.id}>
                                <a
                                    href={`#${item.id}`}
                                    className='text-muted-foreground transition-colors hover:text-foreground hover:underline'
                                >
                                    {idx + 1}. {item.label}
                                </a>
                            </li>
                        ))}
                    </ol>
                </nav>
            )}

            {/* Document Body */}
            <article className='prose prose-zinc max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-h2:mt-10 prose-h2:border-b prose-h2:border-border/60 prose-h2:pb-2 prose-h2:text-xl prose-h3:text-base prose-a:text-foreground prose-a:underline prose-a:underline-offset-4 hover:prose-a:text-muted-foreground'>
                {children}
            </article>

            {/* Footer Contact Card */}
            <aside className='mt-12 flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between'>
                <div className='space-y-1'>
                    <p className='text-sm font-semibold text-foreground'>
                        Questions about this document?
                    </p>
                    <p className='text-xs text-muted-foreground'>
                        CardLedger is operated independently by {LEGAL_OPERATOR_NAME} in California,
                        USA.
                    </p>
                </div>
                <a
                    href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                    className='inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent'
                >
                    <Mail className='h-3.5 w-3.5' aria-hidden='true' />
                    {LEGAL_CONTACT_EMAIL}
                </a>
            </aside>
        </main>
    );
}
