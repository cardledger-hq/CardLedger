import { cacheLife, cacheTag } from 'next/cache';
import { LATEST_UPDATES } from '@/src/lib/landingRoadmap';
import { fetchKanbanRoadmapItems } from '@/src/lib/githubRoadmap';
import { RoadmapSectionView } from './RoadmapSectionView';

async function getCachedKanbanRoadmap() {
    'use cache';
    cacheLife('hours');
    cacheTag('landing-roadmap');
    return fetchKanbanRoadmapItems();
}

export async function RoadmapSection() {
    const roadmap = await getCachedKanbanRoadmap();

    return (
        <RoadmapSectionView
            latestUpdates={LATEST_UPDATES}
            upcomingItems={roadmap.items}
            totalUpcomingCount={roadmap.totalCount}
        />
    );
}
