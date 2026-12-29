import type { Metadata } from 'next';
import { buildPublicProfileMetadata } from '../../_lib/profileMetadata';
import { ProfilePortfolioRoute } from '../../_components/ProfilePortfolioRoute';

const SECTION = { key: 'portfolio', label: 'Portfolio', path: 'portfolio' } as const;

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username, SECTION);
}

export default function PublicProfilePortfolioPage() {
    return <ProfilePortfolioRoute />;
}
