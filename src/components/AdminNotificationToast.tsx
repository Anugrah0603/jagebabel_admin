'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileWarning,
  HeartHandshake,
  ThumbsUp,
  Bell,
  X,
  Send,
  Satellite,
} from '@/components/icons';
import { store } from '@/lib/store';
import { NotificationItem } from '@/types';
import {
  cleanNotifTitle,
  cleanNotifMessage,
  resolveNotifHref,
  getNotifBadgeLabel,
} from '@/lib/notificationFormat';

function getVisualStyle(type: NotificationItem['type']) {
  switch (type) {
    case 'satellite_alert':
      return {
        bg: 'bg-orange-50',
        border: 'border-orange-200/90',
        iconColor: 'text-orange-600',
        bar: 'bg-orange-500',
        Icon: Satellite,
      };
    case 'report_disposition':
      return {
        bg: 'bg-indigo-50',
        border: 'border-indigo-200/80',
        iconColor: 'text-indigo-600',
        bar: 'bg-indigo-600',
        Icon: Send,
      };
    case 'new_report':
      return {
        bg: 'bg-red-50',
        border: 'border-red-200/80',
        iconColor: 'text-red-600',
        bar: 'bg-red-500',
        Icon: FileWarning,
      };
    case 'report_support':
      return {
        bg: 'bg-sky-50',
        border: 'border-sky-200/80',
        iconColor: 'text-sky-600',
        bar: 'bg-sky-500',
        Icon: ThumbsUp,
      };
    case 'new_donation':
    case 'donasi':
      return {
        bg: 'bg-blue-50',
        border: 'border-blue-200/80',
        iconColor: 'text-[#0076F8]',
        bar: 'bg-[#0076F8]',
        Icon: HeartHandshake,
      };
    default:
      return {
        bg: 'bg-slate-100',
        border: 'border-slate-200/80',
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
      }, 5000);
    });

    return unsub;
  }, []);

  if (toasts.length === 0) return null;

  const handleOpen = (item: NotificationItem) => {
    store.markNotificationAsRead(item.id);
    setToasts((prev) => prev.filter((t) => t.id !== item.id));
    router.push(resolveNotifHref(item));
  };

  return (
    <div
      aria-live="polite"
      className="fixed top-[72px] inset-x-3 sm:inset-x-auto sm:right-5 z-50 flex flex-col gap-2 sm:w-[348px] pointer-events-none"
    >
      {toasts.map((item) => {
        const style = getVisualStyle(item.type);
        const Icon = style.Icon;
        const badge = getNotifBadgeLabel(item.type);
        const title = cleanNotifTitle(item.title, 42);
        const message = cleanNotifMessage(item.message, 84);

        return (
          <div
            key={item.id}
            role="status"
            onClick={() => handleOpen(item)}
            className="pointer-events-auto animate-notif-slide cursor-pointer group relative overflow-hidden rounded-2xl bg-white border border-slate-200/90 shadow-[0_14px_32px_-10px_rgba(15,23,42,0.22)] hover:border-blue-300 transition-colors"
          >
            <div className="px-3.5 py-3 flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl ${style.bg} border ${style.border} flex items-center justify-center shrink-0`}
              >
                <Icon size={17} className={style.iconColor} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={`text-[10px] font-bold uppercase tracking-wide ${style.iconColor}`}>
                    {badge}
                  </span>
                  <span className="text-[10px] text-slate-300">•</span>
                  <span className="text-[10px] text-slate-400">Baru saja</span>
                </div>
                <p className="text-[12.5px] font-bold text-slate-900 leading-tight truncate">
                  {title}
                </p>
                {message && (
                  <p className="text-[11px] text-slate-600 leading-snug line-clamp-2 mt-0.5">
                    {message}
                  </p>
                )}
              </div>

              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={(e) => {
                  e.stopPropagation();
                  setToasts((prev) => prev.filter((t) => t.id !== item.id));
                }}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            <div className="h-[2.5px] w-full bg-slate-100 overflow-hidden">
              <div className={`h-full w-full ${style.bar} animate-notif-progress`} />
            </div>
          </div>
        );
      })}
    </div>
  );
};
