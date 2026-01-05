'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function HeaderNav() {
    const pathname = usePathname();

    // We still use this to hide navigation links on auth pages
    const isAuthRoute =
        pathname === '/login' || pathname === '/register';

    return (
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-3">
            <Link href="/" className="shrink-0 flex items-center">
                <img
                    src="/icon.png"
                    alt="Lot Tracker"
                    className="h-8 w-auto rounded-md"
                />
            </Link>

            {!isAuthRoute && (
                <div className="flex items-center gap-3 sm:gap-6 flex-1 justify-end min-w-0">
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

    const activeClass = 'text-foreground font-semibold';

    // CHANGE: Darkened text-zinc-600 to text-zinc-700 for better contrast in light mode
    const inactiveClass = 'text-zinc-700 dark:text-zinc-400 hover:text-foreground';

    return (
        <Link href={href} className={`${base} ${active ? activeClass : inactiveClass}`}>
            {children}
        </Link>
    );
}