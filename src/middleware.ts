import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { buildSignInHref, sanitizeAuthRedirectPath } from '@/src/lib/authRedirect';

const GUEST_ONLY_ROUTES = ['/sign-in', '/sign-up'];
const PROTECTED_ROUTES = ['/collection', '/binders', '/wishlist', '/portfolio', '/settings'];

export async function middleware(request: NextRequest) {
    const sessionCookie = getSessionCookie(request);
    const pathname = request.nextUrl.pathname;

    if (sessionCookie && GUEST_ONLY_ROUTES.some((route) => pathname.startsWith(route))) {
        const nextPath = sanitizeAuthRedirectPath(request.nextUrl.searchParams.get('next'));
        return NextResponse.redirect(new URL(nextPath, request.url));
    }

    if (!sessionCookie && PROTECTED_ROUTES.some((route) => pathname.startsWith(route))) {
        const target = `${pathname}${request.nextUrl.search}`;
        return NextResponse.redirect(new URL(buildSignInHref(target), request.url));
    }

    // If cookie exists, let them pass.
    return NextResponse.next();
}

export const config = {
    matcher: [
        '/collection/:path*',
        '/binders/:path*',
        '/wishlist/:path*',
        '/portfolio/:path*',
        '/settings/:path*',
        '/sign-in'
    ]
};
