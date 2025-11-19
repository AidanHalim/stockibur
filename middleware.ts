// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SESSION_COOKIE = 'session';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;

  const isAuthPage =
    pathname === '/login' || pathname === '/register';

  const isProtectedPath =
    pathname === '/' ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/history') ||
    pathname.startsWith('/analytics');

  // If hitting auth pages while already logged in → go to dashboard
  if (isAuthPage && token) {
    const url = new URL('/dashboard', req.url);
    return NextResponse.redirect(url);
  }

  // If protected page and not logged in → to login
  if (isProtectedPath && !token) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Limit middleware to the interesting routes (no /api, no static, etc.)
export const config = {
  matcher: [
    '/',
    '/login',
    '/register',
    '/dashboard/:path*',
    '/history/:path*',
    '/analytics/:path*',
  ],
};
