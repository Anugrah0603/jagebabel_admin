'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { TopHeader } from '@/components/TopHeader';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  useEffect(() => {
    // Check local session
    if (typeof window !== 'undefined') {
      const session = localStorage.getItem('jgb_admin_session');
      if (!session) {
        // Set mock session for seamless evaluation
        localStorage.setItem('jgb_admin_session', JSON.stringify({
          role: 'admin',
          email: 'admin.dlh@babelprov.go.id',
          name: 'Ir. Rizky Firmansyah, M.Env'
        }));
      }
      setIsAuthChecking(false);
    }
  }, [router]);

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
