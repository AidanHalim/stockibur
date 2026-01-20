'use client';

import { usePathname } from 'next/navigation';
import HeaderNav from './HeaderNav';

const HIDDEN_HEADER_ROUTES = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
]);

export default function ConditionalHeader() {
  const pathname = usePathname();

  if (pathname && HIDDEN_HEADER_ROUTES.has(pathname)) {
    return null;
  }

  return (
    <header className="border-b border-border bg-header backdrop-blur-sm sticky top-0 z-30 transition-colors duration-200">
      <HeaderNav />
    </header>
  );
}
