import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Menu,
  QrCode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { HexLogo } from './HexLogo';

interface NavItem {
  to: string;
  label: string;
  badge?: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview & Integrity', icon: LayoutDashboard },
  { to: '/hive-health', label: 'AI Hive Health', icon: Activity },
  { to: '/quality-trade', label: 'Lab Quality & Trade', icon: FlaskConical },
  { to: '/lineage', label: 'Lineage Graph', badge: 'P4', icon: GitBranch },
  { to: '/fraud', label: 'Fraud Watchdog', badge: 'P4', icon: ShieldAlert },
  { to: '/passport', label: 'Consumer Passport', badge: 'P5', icon: QrCode },
];

interface LayoutProps {
  children: ReactNode;
  ledgerSynced: boolean | null;
}

export function Layout({ children, ledgerSynced }: LayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const statusTone =
    ledgerSynced === false
      ? 'border-red-500/35 bg-red-500/10 text-red-300'
      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';

  const statusDotTone =
    ledgerSynced === false ? 'bg-red-400' : 'bg-emerald-400';

  const statusText =
    ledgerSynced === false
      ? 'Integrity Alert • Check Ledger'
      : 'Ledger Synced • SHA-256 Active';

  return (
    <div className="honeycomb-bg min-h-screen flex text-slate-100 relative overflow-x-hidden">
      {/* Subtle radial amber ambient glow behind top area */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 h-[380px] w-[900px] rounded-full bg-amber-500/[0.06] blur-[120px]"
      />

      {/* Mobile backdrop */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-amber-500/15 bg-[#0D1018]/90 backdrop-blur-xl transition-all duration-300 lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? 'w-[78px]' : 'w-[264px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Sidebar header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-amber-500/10">
          <HexLogo collapsed={collapsed} />
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:text-amber-300 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1.5">
          {!collapsed && (
            <p className="px-3 pb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/40">
              Command Center
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className="relative block"
              >
                {({ isActive }) => (
                  <div
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'text-[#090B10]'
                        : 'text-slate-300 hover:text-amber-100 hover:bg-amber-500/[0.06]'
                    } ${collapsed ? 'justify-center px-2' : ''}`}
                    title={collapsed ? item.label : undefined}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeNavPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 shadow-[0_0_20px_-4px_rgba(245,158,11,0.5)]"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#090B10]' : 'text-amber-400/80 group-hover:text-amber-300'
                      }`}
                    />
                    {!collapsed && (
                      <>
                        <span className="relative z-10 truncate flex-1">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`relative z-10 rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                              isActive
                                ? 'bg-[#090B10]/15 text-[#090B10]'
                                : 'bg-amber-500/10 text-amber-300/70 border border-amber-500/20'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Collapse toggle (desktop) */}
        <div className="hidden lg:flex items-center justify-between border-t border-amber-500/10 p-3">
          {!collapsed && (
            <div className="px-2 font-mono text-[10px] text-slate-500">
              API: localhost:8000
            </div>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/15 bg-surface/70 text-amber-300/80 transition hover:border-amber-400/40 hover:text-amber-200"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-amber-500/10 bg-[#090B10]/75 px-4 sm:px-8 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-amber-500/20 bg-surface/80 p-2 text-amber-300 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber-200/50">
                Cryptographic Traceability Network
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md ${statusTone}`}
          >
            <span className="relative flex h-2.5 w-2.5 items-center justify-center">
              <span
                className={`hex-clip absolute inset-0 animate-ping opacity-60 ${statusDotTone}`}
              />
              <span className={`hex-clip relative h-2 w-2 ${statusDotTone}`} />
            </span>
            <span className="font-mono text-[11px] tracking-tight">{statusText}</span>
          </div>
        </header>

        {/* Page container with AnimatePresence */}
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8 max-w-7xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
