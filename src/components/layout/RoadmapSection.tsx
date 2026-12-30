import { cacheLife, cacheTag } from 'next/cache';
import { fetchPublicRoadmap } from '@/src/lib/githubRoadmap';
import { RoadmapSectionView } from './RoadmapSectionView';

async function getCachedPublicRoadmap() {
    'use cache';
    cacheLife('hours');
    cacheTag('landing-roadmap');
    return fetchPublicRoadmap();
}

export async function RoadmapSection() {
    const roadmap = await getCachedPublicRoadmap();

    return (
        <RoadmapSectionView
            latestUpdates={roadmap.latestUpdates}
            upcomingItems={roadmap.upcomingItems}
            totalUpcomingCount={roadmap.totalUpcomingCount}
        />
    );
}
