'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import PortfolioSwitcher from './PortfolioSwitcher';

export default function HeaderNav() {
    const pathname = usePathname();

    const isAuthRoute =
        pathname === '/login' || pathname === '/register';

    return (
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-3">
            {/* Logo */}
            <Link href="/" className="shrink-0 flex items-center">
                <img
                    src="/icon.png"
                    alt="Lot Tracker"
                    className="h-8 w-auto rounded-md"
                />
            </Link>

            {!isAuthRoute && (
                <>
                    {/* Middle Nav (Scrollable on mobile) */}
                    <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar mask-linear px-2">
                        <nav className="flex items-center gap-4 sm:gap-6 text-sm sm:text-base whitespace-nowrap">
                            <NavLink href="/dashboard" pathname={pathname}>Dashboard</NavLink>
                            <NavLink href="/analytics" pathname={pathname}>Analytics</NavLink>
                            <NavLink href="/history" pathname={pathname}>History</NavLink>
                        </nav>
                    </div>

                    {/* Right Icons (Fixed) */}
                    <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-border/50">
                        {/* Portfolio Switcher */}
                        <PortfolioSwitcher />

                        {/* Settings Icon Link */}
                        <Link
                            href="/settings"
                            className={`p-2 rounded-md transition-colors ${
                                pathname === '/settings'
                                    ? 'text-foreground bg-muted/10'
                                    : 'text-muted hover:text-foreground hover:bg-muted/10'
                            }`}
                            title="Settings"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                        </Link>
                    </div>
                </>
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
    const inactiveClass = 'text-zinc-700 dark:text-zinc-400 hover:text-foreground';

    return (
        <Link href={href} className={`${base} ${active ? activeClass : inactiveClass}`}>
            {children}
        </Link>
    );
}