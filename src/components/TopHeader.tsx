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
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getCurrentAdminSession } from '@/lib/donationUtils';
import { NotificationItem } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';

interface TopHeaderProps {
  isSidebarCollapsed: boolean;
}

type NotifFilter = 'all' | 'report_disposition' | 'new_report' | 'report_support' | 'new_donation';

export const TopHeader: React.FC<TopHeaderProps> = ({ isSidebarCollapsed }) => {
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
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserNotifPerm(perm);
    } catch {
      // Ignore
    }
  };

  const getPageTitle = () => {
    if (pathname === '/') return 'Ringkasan Dashboard';
    if (pathname.startsWith('/laporan/')) return 'Detail & Moderasi Laporan';
    if (pathname.startsWith('/laporan')) return 'Manajemen Laporan Warga';
    if (pathname.startsWith('/peta')) return 'Peta Monitoring Spasial Babel';
    if (pathname.startsWith('/donasi/')) return 'Detail & Pratinjau Donasi';
    if (pathname.startsWith('/donasi')) return 'Program Donasi Restorasi';
    if (pathname.startsWith('/berita/')) return 'Detail & Pratinjau Berita';
    if (pathname.startsWith('/berita')) return 'Manajemen Berita & Edukasi';
    if (pathname.startsWith('/pengguna')) return 'Manajemen Pengguna & Relawan';
    if (pathname.startsWith('/pengaturan')) return 'Pengaturan Sistem DLH';
    return 'JageBabel Admin';
  };

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('jgb_admin_session');
    }
    setShowLogoutModal(false);
    router.push('/login');
  };

  const filteredNotifs = notifications.filter((n) => {
    if (notifFilter === 'all') return true;
    return n.type === notifFilter;
  });

  const renderNotifIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'report_disposition':
        return (
          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Send size={15} />
          </div>
        );
      case 'new_report':
        return (
          <div className="w-8 h-8 rounded-lg bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
            <FileWarning size={15} />
          </div>
        );
      case 'report_support':
        return (
          <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shrink-0">
            <ThumbsUp size={15} />
          </div>
        );
      case 'new_donation':
      case 'donasi':
        return (
          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#0076F8] flex items-center justify-center shrink-0">
            <HeartHandshake size={15} />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
            <Bell size={15} />
          </div>
        );
    }
  };

  const formatTimeAgo = (iso: string) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Baru saja';
    if (mins < 60) return `${mins} mnt lalu`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} jam lalu`;
    return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  };

  return (
    <>
      <header
        className={`fixed top-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-surface-border transition-all duration-300 ease-in-out flex items-center justify-between px-6 ${
          isSidebarCollapsed ? 'left-[76px]' : 'left-[260px]'
        }`}
      >
        {/* Dynamic Breadcrumb / Page Title */}
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-ink-primary tracking-tight">
            {getPageTitle()}
          </h1>
          <span className="text-[11px] text-ink-muted">|</span>
          <span className="text-[11px] text-ink-secondary hidden sm:inline">
            DLH Provinsi Kepulauan Bangka Belitung
          </span>
          <span
            title={`Supabase Realtime: ${realtimeStatus}`}
            className={`hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              realtimeStatus === 'connected'
                ? 'bg-sky-50 text-[#0076F8] border-sky-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <Radio size={10} className={realtimeStatus === 'connected' ? 'animate-pulse' : ''} />
            {realtimeStatus === 'connected' ? 'Live Sync' : 'Menghubungkan...'}
          </span>
        </div>

        {/* Right Section: Notifications & Profile */}
        <div className="flex items-center gap-3">
          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setShowNotifMenu(!showNotifMenu)}
              className="relative p-2 rounded-xl text-ink-secondary hover:text-primary hover:bg-slate-50 transition-colors"
              title="Notifikasi Laporan, Dukungan & Donasi"
              aria-label="Buka pusat notifikasi"
            >
              {unreadCount > 0 ? <BellRing size={19} className="text-primary" /> : <Bell size={19} />}
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Enhanced Notification Center Dropdown */}
            {showNotifMenu && (
              <div className="absolute right-0 mt-2 w-[380px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-[0_18px_40px_-12px_rgba(15,23,42,0.2)] border border-surface-border overflow-hidden z-50 animate-notif-slide">
                <div className="px-4 py-3 bg-slate-50/70 border-b border-surface-border flex items-center justify-between">
                  <div>
                    <h2 className="text-xs font-bold text-ink-primary">Pusat Notifikasi Live</h2>
                    <p className="text-[10.5px] text-ink-muted">
                      {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua sudah terbaca'}
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => store.markAllNotificationsAsRead()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[11px] font-semibold text-primary hover:bg-blue-100 transition-colors"
                    >
                      <CheckCheck size={13} />
                      <span>Baca Semua</span>
                    </button>
                  )}
                </div>

                {/* Browser Push Opt-In Banner */}
                {browserNotifPerm === 'default' && (
                  <div className="px-4 py-2 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] text-sky-900">
                      Aktifkan notifikasi desktop saat tab admin tertutup?
                    </span>
                    <button
                      type="button"
                      onClick={requestBrowserNotification}
                      className="px-2.5 py-1 rounded-md bg-[#0076F8] text-white text-[10.5px] font-semibold hover:bg-[#005EC4] shrink-0"
                    >
                      Aktifkan
                    </button>
                  </div>
                )}

                {/* Category Filter Pills */}
                <div className="px-3 py-2 border-b border-surface-border flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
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
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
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

                {/* Notification List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {filteredNotifs.length === 0 ? (
                    <div className="py-10 px-4 text-center">
                      <Bell size={22} className="mx-auto text-slate-300 mb-2" />
                      <p className="text-xs font-semibold text-ink-secondary">Belum ada notifikasi</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Laporan, dukungan warga, dan donasi baru akan muncul real-time di sini.
                      </p>
                    </div>
                  ) : (
                    filteredNotifs.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          store.markNotificationAsRead(n.id);
                          setShowNotifMenu(false);
                          if (n.report_id) {
                            router.push(`/laporan/${n.report_id}`);
                          } else if (n.campaign_id) {
                            router.push(`/donasi/${n.campaign_id}`);
                          } else if (n.type === 'new_donation' || n.type === 'donasi') {
                            router.push('/donasi');
                          } else if (n.news_id) {
                            router.push(`/berita/${n.news_id}`);
                          } else if (n.type === 'news') {
                            router.push('/berita');
                          }
                        }}
                        className={`p-3 flex items-start gap-3 cursor-pointer transition-colors hover:bg-slate-50 ${
                          n.is_read ? 'bg-white' : 'bg-blue-50/40'
                        }`}
                      >
                        {renderNotifIcon(n.type)}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <span className={`text-xs leading-snug line-clamp-1 ${n.is_read ? 'font-semibold text-ink-primary' : 'font-bold text-[#0B1F44]'}`}>
                              {n.title}
                            </span>
                            {!n.is_read && (
                              <span className="w-2 h-2 rounded-full bg-[#0076F8] shrink-0 mt-1" />
                            )}
                          </div>
                          <p className="text-[11px] text-ink-secondary leading-relaxed line-clamp-2 mt-0.5">
                            {n.message}
                          </p>
                          <span className="text-[10px] text-ink-muted mt-1 block">
                            {formatTimeAgo(n.created_at)}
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
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center gap-2.5 p-1.5 pl-2 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-surface-border"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#0076F8] to-[#02D0F8] flex items-center justify-center text-white text-xs font-bold ring-2 ring-blue-100 shrink-0">
                {adminInitials}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-ink-primary truncate max-w-[175px]">
                  {adminSession.name}
                </span>
                <span className="text-[10px] font-semibold text-primary">
                  {adminSession.adminLevel === 'provinsi' ? 'Super Admin Provinsi' : 'Admin DLH Kab/Kota'}
                </span>
              </div>
              <ChevronDown size={14} className="text-ink-muted" />
            </button>

            {/* Profile Dropdown Menu */}
            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-card shadow-dropdown border border-surface-border p-2 z-50 animate-scaleUp">
                <div className="px-3 py-2 border-b border-surface-border mb-1">
                  <div className="text-xs font-bold text-ink-primary">{adminSession.name}</div>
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
