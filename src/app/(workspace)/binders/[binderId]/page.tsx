import { Suspense } from 'react';
import { Metadata } from 'next';
import {
    BinderEditorRouteClient,
    BinderEditorRouteSkeleton
} from './_components/BinderEditorRouteClient';

export const metadata: Metadata = {
    title: 'Binder Editor',
    description:
        'Arrange your Pokémon card binder spread, drag cards into pockets, and track chase slots.'
};

async function BinderEditorRouteResolved({
    params
}: {
    params: Promise<{ binderId: string }>;
}) {
    const { binderId } = await params;
    return <BinderEditorRouteClient binderId={binderId} />;
}

export default function DashboardBinderDetailPage({
    params
}: {
    params: Promise<{ binderId: string }>;
}) {
    // `await params` is request-time data — it must stream behind Suspense or
    // prerendering rejects the route (Next 16.3 instant-navigation validation,
    // blocking-prerender-dynamic). The shell carries the skeleton placeholder.
    return (
        <Suspense fallback={<BinderEditorRouteSkeleton />}>
            <BinderEditorRouteResolved params={params} />
        </Suspense>
    );
}
