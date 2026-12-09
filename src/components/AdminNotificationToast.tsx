'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileWarning,
  HeartHandshake,
  ThumbsUp,
  Bell,
  X,
  ArrowUpRight,
  Send,
} from 'lucide-react';
import { store } from '@/lib/store';
import { NotificationItem } from '@/types';

function getVisualStyle(type: NotificationItem['type']) {
  switch (type) {
    case 'report_disposition':
      return {
        label: 'Disposisi Tugas',
        bg: 'bg-indigo-50',
        border: 'border-indigo-200',
        iconColor: 'text-indigo-600',
        bar: 'bg-indigo-600',
        Icon: Send,
      };
    case 'new_report':
      return {
        label: 'Laporan Baru',
        bg: 'bg-red-50',
        border: 'border-red-200',
        iconColor: 'text-red-600',
        bar: 'bg-red-500',
        Icon: FileWarning,
      };
    case 'report_support':
      return {
        label: 'Dukungan Warga',
        bg: 'bg-sky-50',
        border: 'border-sky-200',
        iconColor: 'text-sky-600',
        bar: 'bg-sky-500',
        Icon: ThumbsUp,
      };
    case 'new_donation':
    case 'donasi':
      return {
        label: 'Donasi Masuk',
        bg: 'bg-blue-50',
        border: 'border-blue-200',
        iconColor: 'text-[#0076F8]',
        bar: 'bg-[#0076F8]',
        Icon: HeartHandshake,
      };
    default:
      return {
        label: 'Pembaruan',
        bg: 'bg-slate-50',
        border: 'border-slate-200',
        iconColor: 'text-slate-700',
        bar: 'bg-[#0076F8]',
        Icon: Bell,
      };
  }
}

export const AdminNotificationToast: React.FC = () => {
  const router = useRouter();
  const [toasts, setToasts] = useState<NotificationItem[]>([]);

  useEffect(() => {
    const recentSignatures = new Map<string, number>();

    const unsub = store.subscribeLiveNotifications((item) => {
      const sig = `${item.type}|${item.report_id || ''}|${item.campaign_id || ''}|${item.title.trim().toLowerCase()}`;
      const now = Date.now();
      const prevTs = recentSignatures.get(sig);
      if (prevTs && now - prevTs < 15000) {
        return;
      }
      recentSignatures.set(sig, now);

      setToasts((prev) => {
        if (
          prev.some(
            (t) =>
              t.id === item.id ||
              (t.type === item.type &&
                t.title.trim().toLowerCase() === item.title.trim().toLowerCase() &&
                t.report_id === item.report_id &&
                t.campaign_id === item.campaign_id)
          )
        ) {
          return prev;
        }
        return [item, ...prev].slice(0, 3);
      });

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 5200);
    });

    return unsub;
  }, []);

  if (toasts.length === 0) return null;

  const handleOpen = (item: NotificationItem) => {
    store.markNotificationAsRead(item.id);
    setToasts((prev) => prev.filter((t) => t.id !== item.id));
    if (item.report_id) {
      router.push(`/laporan/${item.report_id}`);
    } else if (item.campaign_id) {
      router.push(`/donasi/${item.campaign_id}`);
    } else if (item.type === 'new_donation' || item.type === 'donasi') {
      router.push('/donasi');
    } else if (item.news_id) {
      router.push(`/berita/${item.news_id}`);
    } else if (item.type === 'news') {
      router.push('/berita');
    }
  };

  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-6 z-50 flex flex-col gap-2.5 w-[360px] max-w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((item) => {
        const style = getVisualStyle(item.type);
        const Icon = style.Icon;

        return (
          <div
            key={item.id}
            role="status"
            onClick={() => handleOpen(item)}
            className="pointer-events-auto animate-notif-slide cursor-pointer group relative overflow-hidden rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22)] hover:border-blue-300 transition-colors"
          >
            <div className="p-3.5 flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl ${style.bg} border ${style.border} flex items-center justify-center shrink-0`}
              >
                <Icon size={18} className={style.iconColor} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${style.iconColor}`}>
                    {style.label}
                  </span>
                  <span className="text-[10px] text-slate-400">Baru saja</span>
                </div>
                <p className="text-xs font-bold text-slate-900 leading-snug line-clamp-1">
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2 mt-0.5">
                  {item.message}
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0076F8] group-hover:underline">
                  <span>Buka Detail</span>
                  <ArrowUpRight size={12} />
                </div>
              </div>

              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={(e) => {
                  e.stopPropagation();
                  setToasts((prev) => prev.filter((t) => t.id !== item.id));
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            <div className="h-[3px] w-full bg-slate-100 overflow-hidden">
              <div className={`h-full w-full ${style.bar} animate-notif-progress`} />
            </div>
          </div>
        );
      })}
    </div>
  );
};
