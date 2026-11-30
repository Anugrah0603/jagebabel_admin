'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, CheckCircle2, ChevronDown, User, Settings, LogOut, ExternalLink } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { ConfirmDialog } from './ConfirmDialog';

interface TopHeaderProps {
  isSidebarCollapsed: boolean;
}

export const TopHeader: React.FC<TopHeaderProps> = ({ isSidebarCollapsed }) => {
  const pathname = usePathname();
  const router = useRouter();
  const store = useAppStore();
  const notifications = store.getNotifications();
  const unreadCount = notifications.filter(n => !n.is_read).length;

  const currentAdmin = store.getCurrentAdmin();
  const adminName = currentAdmin?.full_name || 'Administrator';
  const adminEmail = currentAdmin?.email || 'admin@babelprov.go.id';
  const adminAvatar = currentAdmin?.avatar_url || '';

  const [avatarError, setAvatarError] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Reset avatar error when url changes
  useEffect(() => {
    setAvatarError(false);
  }, [adminAvatar]);

  // Close dropdowns on outside click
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

  const getPageTitle = () => {
    if (pathname === '/') return 'Ringkasan Dashboard';
    if (pathname.startsWith('/laporan/')) return 'Detail & Moderasi Laporan';
    if (pathname.startsWith('/laporan')) return 'Manajemen Laporan Warga';
    if (pathname.startsWith('/peta')) return 'Peta Monitoring Spasial Babel';
    if (pathname.startsWith('/donasi')) return 'Program Donasi Restorasi';
    if (pathname.startsWith('/berita')) return 'Manajemen Berita & Edukasi';
    if (pathname.startsWith('/pengguna')) return 'Manajemen Pengguna & Relawan';
    if (pathname.startsWith('/pengaturan')) return 'Pengaturan Sistem';
    return 'JageBabel Admin';
  };

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('jgb_admin_session');
    }
    store.setCurrentAdmin(null);
    setShowLogoutModal(false);
    router.replace('/login');
  };

  const initials = adminName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase() || 'AD';

  return (
    <>
      <header 
        className={`fixed top-0 right-0 z-30 h-16 bg-white border-b border-surface-border transition-all duration-300 ease-in-out flex items-center justify-between px-6 ${
          isSidebarCollapsed ? 'left-[76px]' : 'left-[260px]'
        }`}
      >
        {/* Dynamic Breadcrumb / Page Title */}
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-bold text-ink-primary tracking-tight">
            {getPageTitle()}
          </h1>
          {!pathname.startsWith('/laporan/') && (
            <>
              <span className="text-[11px] text-ink-muted">|</span>
              <span className="text-[11px] text-ink-secondary hidden sm:inline">
                Provinsi Kepulauan Bangka Belitung
              </span>
            </>
          )}
        </div>

        {/* Right Section: Notifications & Profile */}
        <div className="flex items-center gap-4">
          
          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setShowNotifMenu(!showNotifMenu)}
              className="relative p-2 rounded-xl text-ink-secondary hover:text-primary hover:bg-slate-50 transition-colors"
              title="Notifikasi Laporan & Donasi"
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Notification Dropdown */}
            {showNotifMenu && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-card shadow-dropdown border border-surface-border p-3 z-50 animate-scaleUp">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-surface-border">
                  <span className="text-xs font-bold text-ink-primary">Pemberitahuan</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => store.markAllNotificationsAsRead()}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Tandai Sudah Dibaca
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-ink-muted text-center py-4">Tidak ada notifikasi baru.</p>
                  ) : (
                    notifications.map(n => (
                      <div 
                        key={n.id} 
                        onClick={() => {
                          store.markNotificationAsRead(n.id);
                          if (n.report_id) {
                            router.push(`/laporan/${n.report_id}`);
                            setShowNotifMenu(false);
                          }
                        }}
                        className={`p-2.5 rounded-lg text-xs cursor-pointer transition-colors ${
                          n.is_read ? 'bg-slate-50 text-ink-secondary' : 'bg-blue-50/70 border border-blue-100 text-ink-primary'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-[11px] text-primary">{n.title}</span>
                          <span className="text-[10px] text-ink-muted">
                            {new Date(n.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed line-clamp-2">{n.message}</p>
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
              {adminAvatar && !avatarError ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={adminAvatar}
                  alt={adminName}
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-blue-100 shrink-0 border border-slate-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#0076F8] to-[#02D0F8] flex items-center justify-center text-white text-xs font-bold ring-2 ring-blue-100 shrink-0">
                  {initials}
                </div>
              )}
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-ink-primary truncate max-w-[140px]">
                  {adminName}
                </span>
                <span className="text-[10px] font-semibold text-primary">Admin</span>
              </div>
              <ChevronDown size={14} className="text-ink-muted" />
            </button>

            {/* Profile Dropdown Menu */}
            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-60 bg-white rounded-card shadow-dropdown border border-surface-border p-2 z-50 animate-scaleUp">
                <div className="px-3 py-2 border-b border-surface-border mb-1">
                  <div className="text-xs font-bold text-ink-primary truncate">{adminName}</div>
                  <div className="text-[11px] text-ink-muted truncate">{adminEmail}</div>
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
        description="Apakah Anda yakin ingin keluar dari panel admin JageBabel? Anda harus login kembali untuk mengakses panel kendali."
        confirmLabel="Ya, Keluar"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutModal(false)}
      />
    </>
  );
};
