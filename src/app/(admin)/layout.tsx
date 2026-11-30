'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { TopHeader } from '@/components/TopHeader';
import { useAppStore } from '@/lib/store';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const store = useAppStore();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  useEffect(() => {
    // 1. Cek sesi lokal administrator
    if (typeof window !== 'undefined') {
      const sessionStr = localStorage.getItem('jgb_admin_session');
      if (!sessionStr) {
        router.replace('/login');
        return;
      }

      try {
        const session = JSON.parse(sessionStr);
        if (session?.role !== 'admin' || !session?.email || !session?.expires_at || Date.now() > session.expires_at) {
          localStorage.removeItem('jgb_admin_session');
          router.replace('/login');
          return;
        }

        // Sinkronisasi data admin profil terkini langsung dari Supabase
        void store.fetchCurrentAdmin(session.email);
      } catch {
        localStorage.removeItem('jgb_admin_session');
        router.replace('/login');
        return;
      }

      // 2. Kunci Riwayat Navigasi Browser (Mencegah tombol Undo/Back kembali ke /login)
      window.history.pushState(null, '', window.location.href);
      const handlePopState = () => {
        const active = localStorage.getItem('jgb_admin_session');
        if (active) {
          window.history.pushState(null, '', window.location.href);
        }
      };

      window.addEventListener('popstate', handlePopState);
      setIsAuthChecking(false);

      return () => {
        window.removeEventListener('popstate', handlePopState);
      };
    }
  }, [router, store]);

  if (isAuthChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-bg">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-semibold text-ink-secondary">Memverifikasi Otoritas Admin...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-bg flex">
      {/* Collapsible Sidebar */}
      <Sidebar 
        isCollapsed={isSidebarCollapsed} 
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)} 
      />

      {/* Main Container */}
      <div 
        className={`flex-1 flex flex-col transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'ml-[76px]' : 'ml-[260px]'
        }`}
      >
        {/* Top Header */}
        <TopHeader isSidebarCollapsed={isSidebarCollapsed} />

        {/* Content Workspace */}
        <main className="flex-1 mt-16 p-6 sm:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
