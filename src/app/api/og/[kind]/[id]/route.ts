import { NextResponse } from 'next/server';
import {
    resolveOrGenerateBinderOg,
    resolveOrGenerateProfileOg,
    resolveOrGenerateWishlistOg
} from '@/src/services/ogImageService';

export async function GET(
    _req: Request,
    { params }: { params: Promise<{ kind: string; id: string }> }
) {
    const { kind, id } = await params;
    const cleanId = id?.trim();
    if (!cleanId) {
        return new NextResponse('Not found', {
            status: 404,
            headers: { 'Cache-Control': 'no-store' }
        });
    }

    let result;
    if (kind === 'binder') {
        result = await resolveOrGenerateBinderOg(cleanId);
    } else if (kind === 'profile') {
        result = await resolveOrGenerateProfileOg(cleanId);
    } else if (kind === 'wishlist') {
        result = await resolveOrGenerateWishlistOg(cleanId);
    } else {
        return new NextResponse('Not found', {
            status: 404,
            headers: { 'Cache-Control': 'no-store' }
        });
    }

    if (result.status === 'not_found') {
        return new NextResponse('Not found', {
            status: 404,
            headers: { 'Cache-Control': 'no-store' }
        });
    }

    if (result.status === 'redirect') {
        return NextResponse.redirect(result.url, {
            status: 302,
            headers: { 'Cache-Control': 'public, max-age=300' }
        });
    }

    return new NextResponse(new Uint8Array(result.buffer), {
        status: 200,
        headers: {
            'Content-Type': result.contentType,
            'Cache-Control': result.cacheControl,
            'X-Content-Type-Options': 'nosniff'
        }
    });
}
