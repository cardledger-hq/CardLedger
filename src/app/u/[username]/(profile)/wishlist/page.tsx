import type { Metadata } from 'next';
import { buildPublicProfileMetadata } from '../../_lib/profileMetadata';
import { ProfileWishlistRoute } from '../../_components/ProfileWishlistRoute';

const SECTION = { key: 'wishlist', label: 'Wishlist', path: 'wishlist' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

export default function PublicProfileWishlistPage() {
    return <ProfileWishlistRoute />;
}
