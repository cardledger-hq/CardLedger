import { UsernameOnboardingBanner } from '@/src/components/profile/UsernameOnboardingBanner';

// Auth is enforced where the data lives: tRPC `protectedProcedure` on every
// query/mutation, plus the client-side `useAuthSession` gates in each
// workspace view. A top-level session `await` here would hold `{children}`
// behind a Suspense fallback on every navigation — the exact anti-pattern in
// the Next.js auth guide ("Push dynamic access down"). (SWR navigation fix)
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className='mx-auto flex min-h-screen w-full flex-col px-4 pb-8 pt-4 text-foreground md:px-6 lg:px-8'>
            <UsernameOnboardingBanner />
            <div className='flex-grow'>{children}</div>
        </div>
    );
}
