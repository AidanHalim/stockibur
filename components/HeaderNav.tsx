// components/HeaderNav.tsx
'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';

export default function HeaderNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const isAuthRoute =
    pathname === '/login' || pathname === '/register';

  // Reset "logging out" state whenever the route changes
  useEffect(() => {
    setLoggingOut(false);
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        // if API failed, re-enable the button
        setLoggingOut(false);
        return;
      }
      router.push('/login');
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
      <Link href="/" className="text-sm font-semibold text-white">
        Lot Tracker
      </Link>

      {!isAuthRoute && (
        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-4 text-white">
            <NavLink href="/dashboard" pathname={pathname}>
              Dashboard
            </NavLink>
            <NavLink href="/analytics" pathname={pathname}>
              Analytics
            </NavLink>
            <NavLink href="/history" pathname={pathname}>
              History
            </NavLink>
            <NavLink href="/settings" pathname={pathname}>
              Settings
            </NavLink>
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="text-xs px-3 py-1.5 rounded-md border border-gray-400 text-white hover:bg-gray-800 disabled:opacity-60"
          >
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      )}
    </div>
  );
}

function NavLink({
  href,
  pathname,
  children,
}: {
  href: string;
  pathname: string | null;
  children: React.ReactNode;
}) {
  const active =
    pathname === href || (pathname && pathname.startsWith(href + '/'));
  const base = 'hover:text-blue-300 text-sm';
  const activeClass = 'font-semibold text-blue-300';

  return (
    <Link href={href} className={`${base} ${active ? activeClass : ''}`}>
      {children}
    </Link>
  );
}
