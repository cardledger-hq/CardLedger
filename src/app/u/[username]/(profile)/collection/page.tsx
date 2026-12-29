import type { Metadata } from 'next';
import { buildPublicProfileMetadata } from '../../_lib/profileMetadata';
import { ProfileCollectionRoute } from '../../_components/ProfileCollectionRoute';

const SECTION = { key: 'collection', label: 'Collection', path: 'collection' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

export default function PublicProfileCollectionPage() {
    return <ProfileCollectionRoute />;
}
