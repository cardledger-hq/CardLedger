import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { buildSignInHref, sanitizeAuthRedirectPath } from '@/src/lib/authRedirect';

// `/sign-up` removed: no such route exists (sign-up lives under /sign-in) and
// the matcher below never covered it. (audit G8)
const GUEST_ONLY_ROUTES = ['/sign-in'];
const PROTECTED_ROUTES = ['/collection', '/binders', '/wishlist', '/portfolio', '/settings'];

// Boundary-safe prefix match: '/collection' must not match '/collections'.
const matchesRoute = (pathname: string, route: string) =>
    pathname === route || pathname.startsWith(route + '/');

export async function middleware(request: NextRequest) {
    const sessionCookie = getSessionCookie(request);
    const pathname = request.nextUrl.pathname;

    if (sessionCookie && GUEST_ONLY_ROUTES.some((route) => matchesRoute(pathname, route))) {
        const nextPath = sanitizeAuthRedirectPath(request.nextUrl.searchParams.get('next'));
        return NextResponse.redirect(new URL(nextPath, request.url));
    }

    if (!sessionCookie && PROTECTED_ROUTES.some((route) => matchesRoute(pathname, route))) {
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
