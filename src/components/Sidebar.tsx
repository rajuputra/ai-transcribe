import React from 'react';
import {
  Building2,
  ChevronDown,
  History,
  LogIn,
  LogOut,
  Mic,
  Plus,
  Smartphone,
  X,
} from 'lucide-react';
import type { TenantWorkspace } from '../types/meeting';

export type ActiveNavTab = 'studio' | 'history' | 'tenants' | 'mobile';

interface SidebarProps {
  activeTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  tenants: TenantWorkspace[];
  activeTenant: TenantWorkspace;
  onSwitchTenant: (tenantId: string) => void;
  onOpenCreateTenant: () => void;
  user: {
    isAuthenticated: boolean;
    displayName: string;
    email: string;
    photoURL?: string | null;
  };
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  meetingCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveNavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'studio', label: 'Studio Transkripsi', icon: Mic },
  { id: 'history', label: 'Riwayat Rapat', icon: History },
  { id: 'tenants', label: 'Organisasi & Tim', icon: Building2 },
  { id: 'mobile', label: 'Mobile React Native', icon: Smartphone },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  tenants,
  activeTenant,
  onSwitchTenant,
  onOpenCreateTenant,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  meetingCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[264px]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          SuaraNote
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0F766E]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Multi-Tenant Workspace Selector */}
      <div className="px-4 py-4 border-b border-slate-200">
        <label htmlFor="tenant-switcher" className="block text-xs font-medium text-slate-500 mb-1.5">
          Organisasi Aktif
        </label>
        <div className="relative">
          <select
            id="tenant-switcher"
            aria-label="Pilih organisasi aktif"
            value={activeTenant.id}
            onChange={(e) => onSwitchTenant(e.target.value)}
            className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-9 py-2 text-sm font-medium text-slate-900 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E] truncate"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span className="truncate">
            Peran: <strong className="font-medium text-slate-700 capitalize">{activeTenant.role}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              onOpenCreateTenant();
              onCloseMobile();
            }}
            className="inline-flex items-center gap-1 text-[#0F766E] hover:text-[#115E59] font-medium whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0F766E] rounded"
          >
            <Plus className="w-3.5 h-3.5" />
            Organisasi Baru
          </button>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Menu utama" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                isActive
                  ? 'bg-[#0F766E]/10 text-[#0F766E]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0F766E]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'history' && (
                <span className="font-mono text-xs tabular-nums text-slate-500 ml-2">{meetingCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account / Auth Footer */}
      <div className="p-4 border-t border-slate-200 shrink-0 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {user.displayName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 truncate">{user.displayName}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
        </div>

        {user.isAuthenticated ? (
          <button
            type="button"
            onClick={onSignOut}
            disabled={authLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <LogIn className="w-3.5 h-3.5" />
            {authLoading ? 'Menghubungkan...' : 'Masuk dengan Google'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{sidebarBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full">{sidebarBody}</aside>
        </div>
      )}
    </>
  );
}
