'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { TopHeader } from '@/components/TopHeader';
import { AdminNotificationToast } from '@/components/AdminNotificationToast';
import { CommandPalette } from '@/components/CommandPalette';
import { syncAdminWebPush } from '@/lib/webPush';
import { createClient } from '@/lib/supabase/client';

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  const verifyAdminSession = useCallback(async (isInitial: boolean) => {
    if (typeof window === 'undefined') return;
    const raw = localStorage.getItem('jgb_admin_session');
    if (!raw) {
      router.replace('/login');
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.email || parsed.role !== 'admin') {
        localStorage.removeItem('jgb_admin_session');
        router.replace('/login');
        return;
      }

      const now = Date.now();
      if (typeof parsed.expiresAt === 'number' && now > parsed.expiresAt) {
        localStorage.removeItem('jgb_admin_session');
        try {
          await fetch('/api/auth/session', { method: 'DELETE' });
          const supabase = createClient();
          await supabase.auth.signOut();
        } catch {}
        router.replace('/login?expired=1');
        return;
      }

      // Sinkronkan HttpOnly cookie jika belum terbentuk (untuk sesi lama yg masih aktif di Supabase)
      if (isInitial) {
        try {
          const cookieRes = await fetch('/api/auth/session', { method: 'GET' });
          if (cookieRes.status === 401) {
            const supabase = createClient();
            const { data: sessData } = await supabase.auth.getSession();
            if (sessData.session?.access_token) {
              await fetch('/api/auth/session', {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${sessData.session.access_token}`,
                },
              });
            }
          }
        } catch {}
      }

      // Migrasi sesi lama yang belum memiliki expiresAt -> beri batas 12 jam
      if (typeof parsed.expiresAt !== 'number') {
        parsed.loginAt = parsed.loginAt || now;
        parsed.expiresAt = now + ADMIN_SESSION_TTL_MS;
        localStorage.setItem('jgb_admin_session', JSON.stringify(parsed));
      }
    } catch {
      localStorage.removeItem('jgb_admin_session');
      router.replace('/login');
      return;
    }

    if (isInitial) {
      setIsAuthChecking(false);
      void syncAdminWebPush(false);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/jgb-cache-sw.js').catch(() => undefined);
      }
    }
  }, [router]);

  useEffect(() => {
    void verifyAdminSession(true);

    const intervalId = window.setInterval(() => {
      void verifyAdminSession(false);
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void verifyAdminSession(false);
      }
    };
    const handleFocus = () => {
      void verifyAdminSession(false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [verifyAdminSession]);

  if (isAuthChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-bg">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-semibold text-ink-secondary">Memuat JageBabel Admin...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-bg flex overflow-x-hidden">
      {/* Responsive Sidebar (Desktop Collapsible + Mobile/Tablet Drawer) */}
      <Sidebar 
        isCollapsed={isSidebarCollapsed} 
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Container */}
      <div 
        className={`flex-1 min-w-0 flex flex-col transition-all duration-300 ease-in-out ml-0 ${
          isSidebarCollapsed ? 'lg:ml-[76px]' : 'lg:ml-[260px]'
        }`}
      >
        {/* Top Header */}
        <TopHeader
          isSidebarCollapsed={isSidebarCollapsed}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        {/* Live Floating Notification Window */}
        <AdminNotificationToast />

        {/* Global Command Palette (Ctrl+K / Cmd+K) */}
        <CommandPalette />

        {/* Content Workspace */}
        <main className="flex-1 min-w-0 mt-16 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
