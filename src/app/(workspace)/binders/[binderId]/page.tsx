import { Metadata } from 'next';
import { BinderEditorRouteClient } from './_components/BinderEditorRouteClient';

export const metadata: Metadata = {
    title: 'Binder Editor',
    description:
        'Arrange your Pokémon card binder spread, drag cards into pockets, and track chase slots.'
};

export default function DashboardBinderDetailPage() {
    return <BinderEditorRouteClient />;
}
