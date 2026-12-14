'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileText,
  Map,
  HeartHandshake,
  Newspaper,
  Megaphone,
  MessageSquareText,
  Users,
  Settings,
  LogOut,
  PanelLeftClose,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { BrandLogo } from './BrandLogo';
import { createClient } from '@/lib/supabase/client';
import { useAppStore } from '@/lib/store';
import { unregisterAdminWebPush } from '@/lib/webPush';

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  onToggle,
  isMobileOpen,
  onCloseMobile,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const store = useAppStore();
  const activeReports = store.getReports(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [escalatedCount, setEscalatedCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadEscalated = async () => {
      try {
        const supabase = createClient();
        const { count } = await supabase
          .from('ai_chat_sessions')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'escalated_admin');
        if (active && typeof count === 'number') setEscalatedCount(count);
      } catch {
        // Ignore
      }
    };
    loadEscalated();
    return () => {
      active = false;
    };
  }, [pathname]);

  // Badge dinamis 100% dari database (jumlah laporan berstatus Menunggu / belum_ditangani)
  const pendingCount = useMemo(
    () => activeReports.filter((r) => r.status === 'belum_ditangani').length,
    [activeReports]
  );

  const navItems = [
    { label: 'Dashboard', href: '/', icon: LayoutDashboard },
    {
      label: 'Manajemen Laporan',
      href: '/laporan',
      icon: FileText,
      badge: pendingCount > 0 ? String(pendingCount > 99 ? '99+' : pendingCount) : undefined,
    },
    { label: 'Peta Monitoring', href: '/peta', icon: Map },
    { label: 'Program Donasi', href: '/donasi', icon: HeartHandshake },
    { label: 'Berita', href: '/berita', icon: Newspaper },
    { label: 'Aspirasi Warga', href: '/aspirasi', icon: Megaphone },
    {
      label: 'Inbox Bantuan',
      href: '/bantuan-ai',
      icon: MessageSquareText,
      badge: escalatedCount > 0 ? String(escalatedCount > 99 ? '99+' : escalatedCount) : undefined,
    },
    { label: 'Pengguna', href: '/pengguna', icon: Users },
    { label: 'Pengaturan', href: '/pengaturan', icon: Settings },
  ];

  const handleLogout = async () => {
    await unregisterAdminWebPush();
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('jgb_admin_session');
    }
    setShowLogoutModal(false);
    onCloseMobile();
    router.replace('/login');
  };

  // Pada drawer mobile/tablet selalu tampilkan mode penuh (tidak collapsed)
  const effectiveCollapsed = isCollapsed && !isMobileOpen;

  return (
    <>
      {/* Backdrop overlay khusus mobile/tablet (<lg) */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-900/45 lg:hidden transition-opacity"
        />
      )}

      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 lg:z-40 bg-white border-r border-surface-border flex flex-col transition-all duration-300 ease-in-out select-none overflow-hidden ${
          isMobileOpen ? 'translate-x-0 w-[268px] shadow-2xl' : '-translate-x-full lg:translate-x-0'
        } ${effectiveCollapsed ? 'lg:w-[76px]' : 'lg:w-[260px]'}`}
      >
        {/* Sidebar Header */}
        <div
          className={`h-16 border-b border-surface-border flex items-center shrink-0 ${
            effectiveCollapsed ? 'px-2 justify-center' : 'px-4 justify-between'
          }`}
        >
          {!effectiveCollapsed ? (
            <>
              <BrandLogo size={36} subtitle="ADMIN PORTAL" />
              <button
                type="button"
                onClick={onToggle}
                className="hidden lg:inline-flex p-1.5 rounded-lg text-ink-secondary hover:text-primary hover:bg-surface-bg transition-colors shrink-0 cursor-pointer"
                title="Sembunyikan Menu"
                aria-label="Sembunyikan Menu"
              >
                <PanelLeftClose size={18} />
              </button>
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-slate-100 transition-colors shrink-0"
                aria-label="Tutup Menu"
              >
                <X size={18} />
              </button>
            </>
          ) : (
            <div className="flex items-center justify-center w-full">
              <button
                type="button"
                onClick={onToggle}
                className="group relative flex items-center justify-center p-1 rounded-xl hover:bg-slate-100 hover:scale-105 active:scale-95 transition-all cursor-pointer focus:outline-none"
                title="Buka Menu Sidebar"
                aria-label="Buka Menu Sidebar"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/logo 2.png"
                  alt="Buka Menu Sidebar"
                  width={34}
                  height={34}
                  decoding="async"
                  className="shrink-0 object-contain transition-transform duration-200"
                  style={{ width: 34, height: 34 }}
                />

                <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900 text-white text-[11px] font-medium rounded-md whitespace-nowrap shadow-dropdown opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                  Buka Menu
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Sidebar Nav Items */}
        <div
          className={`flex-1 overflow-y-auto overflow-x-hidden py-4 space-y-1.5 ${
            effectiveCollapsed ? 'px-2' : 'px-3'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={onCloseMobile}
                className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-btn transition-colors text-xs font-semibold ${
                  isActive
                    ? 'bg-primary-soft text-primary font-bold'
                    : 'text-ink-secondary hover:text-ink-primary hover:bg-slate-50'
                } ${effectiveCollapsed ? 'justify-center' : ''}`}
                title={effectiveCollapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-gradient-to-b from-[#02D0F8] to-[#0076F8]" />
                )}
                <Icon size={19} className={`shrink-0 ${isActive ? 'text-primary' : 'text-slate-400 group-hover:text-ink-primary'}`} />

                {!effectiveCollapsed && (
                  <div className="flex items-center justify-between flex-1 truncate">
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-600 border border-red-200 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}

                {effectiveCollapsed && (
                  <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900 text-white text-[11px] font-medium rounded-md whitespace-nowrap shadow-dropdown opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                    {item.label}
                  </div>
                )}
              </Link>
            );
          })}
        </div>

        {/* Sticky Logout Footer */}
        <div className="p-2 border-t border-surface-border bg-white shrink-0">
          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            className={`w-full group relative flex items-center gap-3 py-2.5 rounded-card text-xs font-semibold text-[#DC2626] hover:bg-red-50 transition-colors ${
              effectiveCollapsed ? 'justify-center px-0' : 'px-3'
            }`}
            title={effectiveCollapsed ? 'Keluar' : undefined}
          >
            <LogOut size={18} className="shrink-0 text-[#DC2626]" />
            {!effectiveCollapsed && <span className="truncate">Keluar</span>}

            {effectiveCollapsed && (
              <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900 text-white text-[11px] font-medium rounded-md whitespace-nowrap shadow-dropdown opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                Keluar
              </div>
            )}
          </button>
        </div>
      </aside>

      <ConfirmDialog
        isOpen={showLogoutModal}
        title="Konfirmasi Keluar Sesi"
        description="Apakah Anda yakin ingin keluar dari panel admin JageBabel? Sesi kerja Anda saat ini akan diakhiri."
        confirmLabel="Ya, Keluar"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutModal(false)}
      />
    </>
  );
};
