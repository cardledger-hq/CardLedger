import { Metadata } from 'next';
import { BinderEditorRouteClient } from './_components/BinderEditorRouteClient';

export const metadata: Metadata = {
    title: 'Binder Editor',
    description:
        'Arrange your Pokémon card binder spread, drag cards into pockets, and track chase slots.'
};

export default async function DashboardBinderDetailPage({
    params
}: {
    params: Promise<{ binderId: string }>;
}) {
    // Pass the route param down explicitly: a client-side useParams() here
    // blocks prerendering (Next 16.3 instant-navigation validation) without a
    // Suspense boundary — the server page already has the value. (build fix)
    const { binderId } = await params;
    return <BinderEditorRouteClient binderId={binderId} />;
}
