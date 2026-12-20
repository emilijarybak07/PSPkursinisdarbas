import type { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type ActiveSection = 'discover' | 'aesthetics' | 'directory' | 'saved' | 'admin';

interface TopBarProps {
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  user: User | null;
  isAdmin?: boolean;
  savedCount: number;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TopBar({
  activeSection,
  onNavigate,
  user,
  isAdmin = false,
  savedCount,
  authLoading,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const navItems: Array<{ id: ActiveSection; label: string }> = [
    { id: 'discover', label: 'Discover' },
    { id: 'aesthetics', label: 'Aesthetics' },
    { id: 'directory', label: 'Directory' },
    { id: 'saved', label: user ? `Saved (${savedCount})` : 'Saved' },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin' }] : []),
  ];

  return (
    <header className="safe-area-top sticky top-0 z-30 border-b border-zinc-800 bg-[#0D0E11]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2.5 sm:gap-6 px-3.5 py-3 sm:px-6 sm:py-3.5">
        <button
          type="button"
          onClick={() => onNavigate('discover')}
          className="font-display min-w-0 cursor-pointer truncate text-left text-xl sm:text-2xl font-bold tracking-tight text-[#F4F4F0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EAB308]"
        >
          <span className="sm:hidden">AltFashion</span>
          <span className="hidden sm:inline">Alternative Fashion Finder</span>
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EAB308] ${
                  isActive
                    ? 'text-[#F4F4F0] underline underline-offset-8 decoration-[#EAB308] decoration-2'
                    : item.id === 'admin'
                      ? 'text-[#EAB308] hover:text-[#FACC15]'
                      : 'hover:text-[#F4F4F0]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authLoading}
              className="min-h-[40px] cursor-pointer rounded-sm border border-zinc-700 bg-[#15171C] px-3 sm:px-4 py-2 text-xs font-semibold text-[#F4F4F0] transition-colors hover:border-zinc-500 hover:bg-zinc-800 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="min-h-[40px] cursor-pointer rounded-sm bg-[#EAB308] px-3 sm:px-4 py-2 text-xs font-bold text-[#0D0E11] transition-colors hover:bg-[#FACC15] whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {authLoading ? 'Signing In...' : 'Sign In'}
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row with comfortable 44px touch targets */}
      <nav
        aria-label="Mobile sections"
        className={`grid ${isAdmin ? 'grid-cols-5' : 'grid-cols-4'} md:hidden border-t border-zinc-800/80 px-1.5 py-1 text-[11px] sm:text-xs font-medium text-zinc-400`}
      >
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-h-[42px] cursor-pointer truncate px-1 py-2 text-center ${
                isActive
                  ? 'text-[#F4F4F0] font-semibold underline underline-offset-4 decoration-[#EAB308] decoration-2'
                  : item.id === 'admin'
                    ? 'text-[#EAB308]'
                    : 'hover:text-[#F4F4F0]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
