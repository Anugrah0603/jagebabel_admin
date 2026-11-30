'use client';

import React from 'react';

/**
 * Next.js template.tsx untuk animasi transisi perpindahan halaman yang halus.
 * Berbeda dengan layout.tsx yang persisten, template.tsx di-remount di setiap perpindahan rute.
 */
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="animate-page-enter">
      {children}
    </div>
  );
}
