import { LogOut, User as UserIcon } from 'lucide-react';
import type { User } from '../types';
import { Logo } from './Logo';

export type AppPage = 'dashboard' | 'my-bookings';

interface NavbarProps {
  user: User;
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onLogout: () => void;
  isLoggingOut?: boolean;
}

export function Navbar({
  user,
  activePage,
  onNavigate,
  onLogout,
  isLoggingOut = false,
}: NavbarProps) {
  const navLinkClass = (active: boolean) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap min-h-[38px] inline-flex items-center ${
      active
        ? 'bg-indigo-50 text-[#4F46E5]'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 sm:gap-8 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-lg"
            >
              <Logo size="sm" />
            </button>

            <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className={navLinkClass(activePage === 'dashboard')}
                aria-current={activePage === 'dashboard' ? 'page' : undefined}
              >
                Room Availability
              </button>
              <button
                type="button"
                onClick={() => onNavigate('my-bookings')}
                className={navLinkClass(activePage === 'my-bookings')}
                aria-current={activePage === 'my-bookings' ? 'page' : undefined}
              >
                My Bookings
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700">
              <UserIcon className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span className="font-medium truncate max-w-[160px]">{user.name}</span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-60 transition-colors min-h-[38px]"
            >
              <LogOut className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Compact mobile navigation row */}
        <div className="md:hidden flex items-center justify-between gap-2 pb-2.5 pt-1 border-t border-slate-100">
          <nav className="flex items-center gap-1" aria-label="Mobile navigation">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className={navLinkClass(activePage === 'dashboard')}
              aria-current={activePage === 'dashboard' ? 'page' : undefined}
            >
              Room Availability
            </button>
            <button
              type="button"
              onClick={() => onNavigate('my-bookings')}
              className={navLinkClass(activePage === 'my-bookings')}
              aria-current={activePage === 'my-bookings' ? 'page' : undefined}
            >
              My Bookings
            </button>
          </nav>

          <span className="sm:hidden text-xs font-medium text-slate-600 truncate max-w-[110px]">
            {user.name}
          </span>
        </div>
      </div>
    </header>
  );
}
