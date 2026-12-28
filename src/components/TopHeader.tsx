'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BellRing,
  ChevronDown,
  Settings,
  LogOut,
  FileWarning,
  HeartHandshake,
  ThumbsUp,
  CheckCheck,
  Radio,
  Send,
  Menu,
  CheckCircle2,
  Search,
  Satellite,
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { getCurrentAdminSession } from '@/lib/donationUtils';
import { createClient } from '@/lib/supabase/client';
import { syncAdminWebPush, unregisterAdminWebPush } from '@/lib/webPush';
import {
  cleanNotifTitle,
  cleanNotifMessage,
  formatNotifRelativeTime,
  resolveNotifHref,
  getNotifBadgeLabel,
} from '@/lib/notificationFormat';
import { NotificationItem } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';

interface TopHeaderProps {
  isSidebarCollapsed: boolean;
  onOpenMobileMenu: () => void;
}

type NotifFilter = 'all' | 'satellite_alert' | 'report_disposition' | 'new_report' | 'report_support' | 'new_donation';

export const TopHeader: React.FC<TopHeaderProps> = ({ isSidebarCollapsed, onOpenMobileMenu }) => {
  const pathname = usePathname();
  const router = useRouter();
  const store = useAppStore();
  const notifications = store.getNotifications();
  const unreadCount = notifications.filter(n => !n.is_read).length;
  const realtimeStatus = store.getRealtimeStatus();
  const [adminSession, setAdminSession] = useState(() => getCurrentAdminSession());

  useEffect(() => {
    setAdminSession(getCurrentAdminSession());
  }, [pathname]);

  const adminInitials = adminSession.name
    .replace(/^DLH\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'DL';

  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [notifFilter, setNotifFilter] = useState<NotifFilter>('all');
  const [browserNotifPerm, setBrowserNotifPerm] = useState<string>('default');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserNotifPerm(Notification.permission);
    }
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifMenu(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const requestBrowserNotification = async () => {
    const res = await syncAdminWebPush(true);
    setBrowserNotifPerm(res.permission);
  };

  const getPageTitle = () => {
    if (pathname === '/') return 'Ringkasan Dashboard';
    if (pathname.startsWith('/laporan/')) return 'Detail & Moderasi Laporan';
    if (pathname.startsWith('/laporan')) return 'Manajemen Laporan Warga';
    if (pathname.startsWith('/peta')) return 'Peta Monitoring Spasial';
    if (pathname.startsWith('/donasi/')) return 'Detail Program Donasi';
    if (pathname.startsWith('/donasi')) return 'Program Donasi Restorasi';
    if (pathname.startsWith('/berita/')) return 'Detail Warta Babel';
    if (pathname.startsWith('/berita')) return 'Manajemen Berita & Edukasi';
    if (pathname.startsWith('/aspirasi')) return 'Aspirasi Warga Babel';
    if (pathname.startsWith('/bantuan-ai')) return 'Inbox Bantuan & Eskalasi AI';
    if (pathname.startsWith('/pengguna')) return 'Manajemen Pengguna';
    if (pathname.startsWith('/pengaturan')) return 'Pengaturan Sistem DLH';
    return 'JageBabel Admin';
  };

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
    router.replace('/login');
  };

  const filteredNotifs = notifications.filter((n) => {
    if (notifFilter === 'all') return true;
    return n.type === notifFilter;
  });

  const renderNotifIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'satellite_alert':
        return (
          <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <Satellite size={14} />
          </div>
        );
      case 'report_disposition':
        return (
          <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Send size={14} />
          </div>
        );
      case 'new_report':
        return (
          <div className="w-8 h-8 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
            <FileWarning size={14} />
          </div>
        );
      case 'report_support':
        return (
          <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shrink-0">
            <ThumbsUp size={14} />
          </div>
        );
      case 'new_donation':
      case 'donasi':
        return (
          <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-[#0076F8] flex items-center justify-center shrink-0">
            <HeartHandshake size={14} />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-xl bg-[#EAF4FF] text-[#0076F8] flex items-center justify-center shrink-0">
            <Bell size={14} />
          </div>
        );
    }
  };

  return (
    <>
      <header
        className={`fixed top-0 right-0 left-0 z-30 h-16 bg-white/95 border-b border-surface-border transition-all duration-300 ease-in-out flex items-center justify-between gap-2 px-3 sm:px-5 lg:px-6 ${
          isSidebarCollapsed ? 'lg:left-[76px]' : 'lg:left-[260px]'
        }`}
      >
        {/* Left: Hamburger (Mobile/Tablet) + Dynamic Page Title */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Buka navigasi menu"
            className="lg:hidden w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-[#0076F8] hover:bg-blue-50 transition-colors shrink-0"
          >
            <Menu size={20} />
          </button>

          <h1 className="text-sm font-bold text-ink-primary tracking-tight truncate">
            {getPageTitle()}
          </h1>
          <span className="text-[11px] text-ink-muted hidden md:inline shrink-0">|</span>
          <span className="text-[11px] text-ink-secondary hidden md:inline truncate max-w-[220px]">
            {adminSession.name}
          </span>
          <span
            title={`Supabase Realtime: ${realtimeStatus}`}
            className={`hidden xl:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
              realtimeStatus === 'connected'
                ? 'bg-sky-50 text-[#0076F8] border-sky-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <Radio size={10} className={realtimeStatus === 'connected' ? 'animate-pulse' : ''} />
            {realtimeStatus === 'connected' ? 'Live Sync' : 'Menghubungkan...'}
          </span>
        </div>

        {/* Right Section: Quick Search (Ctrl+K), Notifications & Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('jgb:open-command-palette'))}
            title="Pencarian Cepat & Navigasi (Ctrl+K)"
            className="hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-slate-50 hover:bg-[#EAF4FF] border border-surface-border text-xs text-ink-secondary hover:text-[#0076F8] transition-colors cursor-pointer"
          >
            <Search size={14} className="text-[#0076F8]" />
            <span className="font-medium">Cari cepat...</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-500">
              Ctrl K
            </kbd>
          </button>

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setShowNotifMenu(!showNotifMenu);
                setShowProfileMenu(false);
              }}
              className="relative w-10 h-10 rounded-xl flex items-center justify-center text-[#0076F8] hover:bg-blue-50 transition-colors"
              title="Notifikasi Laporan, Dukungan & Donasi"
              aria-label="Buka pusat notifikasi"
            >
              {unreadCount > 0 ? <BellRing size={19} className="text-[#0076F8]" /> : <Bell size={19} className="text-[#0076F8]" />}
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9.5px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Redesigned Compact & Responsive Notification Popover */}
            {showNotifMenu && (
              <div className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[372px] bg-white rounded-2xl shadow-[0_18px_40px_-12px_rgba(15,23,42,0.22)] border border-surface-border overflow-hidden z-50 animate-notif-slide">
                <div className="px-4 py-3 bg-slate-50/80 border-b border-surface-border flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xs font-bold text-ink-primary">Notifikasi</h2>
                    <p className="text-[10.5px] text-ink-muted truncate">
                      {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua sudah dibaca'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {browserNotifPerm === 'granted' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-[10px] font-semibold text-primary border border-blue-100">
                        <CheckCircle2 size={11} />
                        Push Aktif
                      </span>
                    )}
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => store.markAllNotificationsAsRead()}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 text-[11px] font-semibold text-primary hover:bg-blue-100 transition-colors"
                      >
                        <CheckCheck size={13} />
                        <span>Baca</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Background Web Push Opt-In */}
                {browserNotifPerm === 'default' && (
                  <div className="px-3.5 py-2 bg-sky-50 border-b border-sky-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-sky-900 leading-snug">
                      Aktifkan push agar notif tetap masuk saat tab ditutup.
                    </span>
                    <button
                      type="button"
                      onClick={requestBrowserNotification}
                      className="px-2.5 py-1 rounded-lg bg-[#0076F8] text-white text-[10.5px] font-bold hover:bg-[#005EC4] shrink-0"
                    >
                      Aktifkan
                    </button>
                  </div>
                )}

                {/* Compact Category Filter Pills */}
                <div className="px-3 py-2 border-b border-surface-border flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'satellite_alert', label: 'Satelit' },
                      { id: 'report_disposition', label: 'Disposisi' },
                      { id: 'new_report', label: 'Laporan' },
                      { id: 'report_support', label: 'Dukungan' },
                      { id: 'new_donation', label: 'Donasi' },
                    ] as const
                  ).map((tab) => {
                    const active = notifFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setNotifFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#0076F8] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Clean Scannable Notification List */}
                <div className="max-h-[60vh] sm:max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {filteredNotifs.length === 0 ? (
                    <div className="py-10 px-4 text-center">
                      <Bell size={20} className="mx-auto text-[#0076F8] mb-2" />
                      <p className="text-xs font-semibold text-ink-secondary">Tidak ada notifikasi</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Pembaruan real-time untuk akun Anda muncul di sini.
                      </p>
                    </div>
                  ) : (
                    filteredNotifs.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          store.markNotificationAsRead(n.id);
                          setShowNotifMenu(false);
                          router.push(resolveNotifHref(n));
                        }}
                        className={`px-3.5 py-2.5 flex items-start gap-2.5 cursor-pointer transition-colors hover:bg-slate-50 ${
                          n.is_read ? 'bg-white' : 'bg-blue-50/45'
                        }`}
                      >
                        {renderNotifIcon(n.type)}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[12px] leading-tight truncate ${
                                n.is_read ? 'font-semibold text-ink-primary' : 'font-bold text-[#0B1F44]'
                              }`}
                            >
                              {cleanNotifTitle(n.title, 38)}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-ink-muted tabular-nums">
                                {formatNotifRelativeTime(n.created_at)}
                              </span>
                              {!n.is_read && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0076F8]" />
                              )}
                            </div>
                          </div>
                          <p className="text-[11px] text-ink-secondary leading-snug line-clamp-2 mt-0.5">
                            {cleanNotifMessage(n.message, 86)}
                          </p>
                          <span className="inline-block mt-1 text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">
                            {getNotifBadgeLabel(n.type)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Admin Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setShowProfileMenu(!showProfileMenu);
                setShowNotifMenu(false);
              }}
              className="flex items-center gap-2 p-1 sm:p-1.5 sm:pl-2 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-surface-border"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#0076F8] to-[#02D0F8] flex items-center justify-center text-white text-xs font-bold ring-2 ring-blue-100 shrink-0">
                {adminInitials}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-ink-primary truncate max-w-[155px]">
                  {adminSession.name}
                </span>
                <span className="text-[10px] font-semibold text-primary">
                  {adminSession.adminLevel === 'provinsi' ? 'Super Admin Provinsi' : 'Admin DLH Kab/Kota'}
                </span>
              </div>
              <ChevronDown size={14} className="text-[#0076F8] hidden sm:block" />
            </button>

            {/* Profile Dropdown Menu */}
            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] bg-white rounded-card shadow-dropdown border border-surface-border p-2 z-50 animate-scaleUp">
                <div className="px-3 py-2 border-b border-surface-border mb-1">
                  <div className="text-xs font-bold text-ink-primary truncate">{adminSession.name}</div>
                  <div className="text-[11px] text-ink-muted truncate">{adminSession.email}</div>
                  <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                    adminSession.adminLevel === 'provinsi'
                      ? 'bg-blue-50 text-primary border border-blue-100'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}>
                    {adminSession.adminLevel === 'provinsi' ? 'DLH Provinsi (Akses Penuh)' : `Wilayah: ${adminSession.domicile}`}
                  </span>
                </div>

                <Link
                  href="/pengaturan"
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-btn text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-slate-50 transition-colors"
                >
                  <Settings size={14} />
                  <span>Pengaturan Akun</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setShowLogoutModal(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-btn text-xs font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
                >
                  <LogOut size={14} />
                  <span>Keluar</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <ConfirmDialog
        isOpen={showLogoutModal}
        title="Konfirmasi Keluar Sesi"
        description="Apakah Anda yakin ingin keluar dari panel admin JageBabel DLH Babel?"
        confirmLabel="Ya, Keluar"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutModal(false)}
      />
    </>
  );
};
