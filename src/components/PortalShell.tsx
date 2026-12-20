import { LogOut, Menu, X } from 'lucide-react';
import { useState, type ComponentType, type ReactNode } from 'react';
import type { AuthUser } from '../types';

export interface PortalNavItem {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

interface PortalShellProps {
  portalName: string;
  user: AuthUser;
  navItems: PortalNavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onLogout: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function PortalShell({
  portalName,
  user,
  navItems,
  activeTab,
  onSelectTab,
  onLogout,
  headerRight,
  children,
}: PortalShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem = navItems.find((item) => item.id === activeTab) ?? navItems[0];

  const handleSelect = (id: string) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0B1F3A]">
      {/* Desktop Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0B1F3A] text-white border-r border-[#122B4E]">
        <div className="px-6 py-6 border-b border-white/10">
          <div className="font-display text-base font-bold tracking-tight text-white">
            RGUKT Basar
          </div>
          <div className="mt-1 text-xs text-slate-300">
            {portalName}
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label={portalName}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-5 border-t border-white/10 space-y-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{user.fullName}</div>
            <div className="text-xs text-slate-300 truncate">
              {user.identifier}
              {user.skill ? ` · ${user.skill}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-100 border border-white/20 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#071529]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] flex flex-col bg-[#0B1F3A] text-white h-full z-10">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div>
                <div className="font-display text-base font-bold text-white">RGUKT Basar</div>
                <div className="text-xs text-slate-300">{portalName}</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-200 hover:text-white rounded-md cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1" aria-label={portalName}>
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap text-left cursor-pointer ${
                      isActive
                        ? 'bg-[#0F766E] text-white'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="px-5 py-4 border-t border-white/10 space-y-3">
              <div>
                <div className="text-sm font-semibold text-white truncate">{user.fullName}</div>
                <div className="text-xs text-slate-300 truncate">
                  {user.identifier}
                  {user.skill ? ` · ${user.skill}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-white border border-white/20 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#0B1F3A] hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">{portalName}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-display font-semibold text-[#0B1F3A] truncate">
                {activeItem?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerRight}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
