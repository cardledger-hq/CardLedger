import type { Metadata } from 'next';
import { buildPublicProfileMetadata } from '../../_lib/profileMetadata';
import { ProfileBindersRoute } from '../../_components/ProfileBindersRoute';

const SECTION = { key: 'binders', label: 'Public Binders', path: 'binders' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

export default function PublicProfileBindersPage() {
    return <ProfileBindersRoute />;
}
