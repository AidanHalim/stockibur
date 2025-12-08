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
        setLoggingOut(false);
        return;
      }
      router.push('/login');
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-3">
      {/* CHANGE: Replaced text with Icon sized to header (h-8 = 32px) */}
      <Link href="/" className="shrink-0 flex items-center">
        <img 
          src="/icon.png" 
          alt="Lot Tracker" 
          className="h-8 w-auto rounded-md" // Added rounded-md for polish
        />
      </Link>

      {!isAuthRoute && (
        <div className="flex items-center gap-3 sm:gap-6 flex-1 justify-end min-w-0">
          {/* CHANGE: Increased text size to text-sm sm:text-base */}
          <nav className="flex items-center gap-4 sm:gap-6 text-sm sm:text-base overflow-x-auto whitespace-nowrap no-scrollbar mask-linear pr-1">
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
            className="shrink-0 text-xs px-3 py-1.5 rounded-md border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 hover:bg-zinc-900 transition-all disabled:opacity-60"
          >
            {loggingOut ? '...' : 'Log out'}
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
  
  const base = 'transition-colors duration-200';
  const activeClass = 'text-white font-medium';
  const inactiveClass = 'text-zinc-400 hover:text-zinc-200';

  return (
    <Link href={href} className={`${base} ${active ? activeClass : inactiveClass}`}>
      {children}
    </Link>
  );
}