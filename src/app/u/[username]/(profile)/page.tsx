import type { Metadata } from 'next';
import { buildPublicProfileMetadata } from '../_lib/profileMetadata';
import { ProfileOverviewView } from '../_components/ProfileOverviewView';

export async function generateMetadata({
    params
}: {
    params: Promise<{ username: string }>;
}): Promise<Metadata> {
    const { username } = await params;
    return buildPublicProfileMetadata(username);
}

export default function PublicProfileOverviewPage() {
    return <ProfileOverviewView />;
}
