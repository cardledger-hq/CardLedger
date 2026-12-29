import type { Metadata } from 'next';
import { buildPublicProfileMetadata } from '../../_lib/profileMetadata';
import { ProfileTradeRoute } from '../../_components/ProfileTradeRoute';

const SECTION = { key: 'trade', label: 'For Trade / Sale', path: 'trade' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

export default function PublicProfileTradePage() {
    return <ProfileTradeRoute />;
}
