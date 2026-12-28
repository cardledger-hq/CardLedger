import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Button } from '@/src/components/ui/button';

export function OwnerPrivateSectionBanner({ sectionLabel }: { sectionLabel: string }) {
    return (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
            <span className='flex items-center gap-2'>
                <Lock className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
                <span>
                    Your {sectionLabel} is set to Private — only you can see this page.
                </span>
            </span>
            <Link href='/settings' className='font-medium text-primary hover:underline'>
                Change privacy
            </Link>
        </div>
    );
}

export function VisitorPrivateSectionCard({
    username,
    sectionLabel
}: {
    username: string;
    sectionLabel: string;
}) {
    return (
        <div className='flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 py-14 text-center'>
            <div className='flex h-10 w-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground'>
                <Lock className='h-4 w-4' aria-hidden='true' />
            </div>
            <div className='space-y-1'>
                <h2 className='text-sm font-semibold text-foreground'>
                    This {sectionLabel} is private
                </h2>
                <p className='max-w-sm text-xs text-muted-foreground'>
                    This collector has chosen to hide their {sectionLabel} from visitors.
                </p>
            </div>
            <Button asChild variant='outline' size='sm'>
                <Link href={`/u/${encodeURIComponent(username)}`}>Back to profile</Link>
            </Button>
        </div>
    );
}
