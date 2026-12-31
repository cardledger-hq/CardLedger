import type { ReactNode } from 'react';
import { FadeInView } from './FadeInView';

const HEADING_CLASSNAMES = 'text-3xl font-semibold tracking-tight md:text-[34px] md:leading-[1.15]';
const DESCRIPTION_CLASSNAMES =
    'text-base leading-relaxed text-muted-foreground md:text-[17px] md:leading-[1.6]';
const DEFAULT_CONTAINER_CLASSNAMES =
    'mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-12';
const DEFAULT_COPY_CLASSNAMES = 'flex flex-col gap-4 lg:col-span-5';
const DEFAULT_DESCRIPTION_CLASSNAMES = `max-w-[46ch] ${DESCRIPTION_CLASSNAMES}`;
const DEFAULT_SHOWCASE_CLASSNAMES =
    'overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:col-span-7';

interface ShowcaseSectionProps {
    id?: string;
    heading: ReactNode;
    description: ReactNode;
    showcase: ReactNode;
    /** Classes for the outer `<section>`. */
    className?: string;
    /** Classes for the inner container. Defaults to the 12-column grid shell. */
    containerClassName?: string;
    /** Classes for the heading/description column. */
    copyClassName?: string;
    /** Classes for the description paragraph. Defaults include `max-w-[46ch]`. */
    descriptionClassName?: string;
    /** Classes for the showcase wrapper; `null` renders the showcase unwrapped. */
    showcaseClassName?: string | null;
    /** Wrap the section in `FadeInView`. Defaults to true. */
    fade?: boolean;
}

/** Landing-page shell shared by the showcase sections below the hero. */
export function ShowcaseSection({
    id,
    heading,
    description,
    showcase,
    className,
    containerClassName = DEFAULT_CONTAINER_CLASSNAMES,
    copyClassName = DEFAULT_COPY_CLASSNAMES,
    descriptionClassName = DEFAULT_DESCRIPTION_CLASSNAMES,
    showcaseClassName = DEFAULT_SHOWCASE_CLASSNAMES,
    fade = true
}: ShowcaseSectionProps) {
    const section = (
        <section id={id} className={className}>
            <div className={containerClassName}>
                <div className={copyClassName}>
                    <h2 className={HEADING_CLASSNAMES}>{heading}</h2>
                    <p className={descriptionClassName}>{description}</p>
                </div>
                {showcaseClassName === null ? showcase : <div className={showcaseClassName}>{showcase}</div>}
            </div>
        </section>
    );

    return fade ? <FadeInView>{section}</FadeInView> : section;
}
