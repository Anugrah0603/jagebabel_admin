'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, deleteToken, isSupported } from 'firebase/messaging';
import { createClient } from '@/lib/supabase/client';
import { getCurrentAdminSession } from '@/lib/donationUtils';
import { store } from '@/lib/store';
import { NotificationItem } from '@/types';

const WEB_PUSH_TOKEN_KEY = 'jgb_admin_fcm_token';

let foregroundUnsub: (() => void) | null = null;
let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

function getFirebaseWebConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    config: { apiKey, authDomain, projectId, messagingSenderId, appId },
    vapidKey,
  };
}

async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/firebase-messaging-sw.js', { scope: '/' })
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function syncAdminWebPush(requestIfDefault = false): Promise<{
  permission: NotificationPermission | 'unsupported';
  tokenSynced: boolean;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { permission: 'unsupported', tokenSynced: false };
  }

  let permission = Notification.permission;
  if (permission === 'default' && requestIfDefault) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { permission: Notification.permission, tokenSynced: false };
    }
  }

  if (permission !== 'granted') {
    return { permission, tokenSynced: false };
  }

  const swReg = await ensureServiceWorker();
  const fb = getFirebaseWebConfig();
  if (!fb) {
    // Fallback aktif: Service Worker + Native Browser Notification (via Supabase Realtime)
    return { permission, tokenSynced: false };
  }

  try {
    const supported = await isSupported();
    if (!supported) {
      return { permission, tokenSynced: false };
    }

    const app = getApps().length > 0 ? getApp() : initializeApp(fb.config);
    const messaging = getMessaging(app);

    const token = await getToken(messaging, {
      vapidKey: fb.vapidKey,
      serviceWorkerRegistration: swReg ?? undefined,
    });

    const admin = getCurrentAdminSession();
    if (token && admin.id) {
      localStorage.setItem(WEB_PUSH_TOKEN_KEY, token);
      const supabase = createClient();

      // Daftarkan ke tabel multi-device via RPC atomik (mencegah kebocoran lintas akun)
      const { error: rpcErr } = await supabase.rpc('register_push_token', {
        p_user_id: admin.id,
        p_token: token,
        p_platform: 'web',
        p_role: 'admin',
        p_device_label: navigator.userAgent.slice(0, 80),
      });

      if (rpcErr) {
        // Fallback jika migrasi SQL belum dijalankan
        await supabase
          .from('profiles')
          .update({ fcm_token: token, updated_at: new Date().toISOString() })
          .eq('id', admin.id);
      }
    }

    // Hubungkan FCM foreground push langsung ke store agar 0 delay & ter-deduplikasi
    if (!foregroundUnsub) {
      foregroundUnsub = onMessage(messaging, (payload) => {
        const data = payload.data || {};
        const notif = payload.notification || {};
        const item: NotificationItem = {
          id: data.notification_id || `fcm-${Date.now()}`,
          title: notif.title || data.title || 'Pembaruan JageBabel',
          message: notif.body || data.body || '',
          type: (data.type || 'new_report') as NotificationItem['type'],
          target_role: 'admin',
          user_id: data.user_id || null,
          report_id: data.report_id || null,
          campaign_id: data.campaign_id || null,
          news_id: data.news_id || null,
          is_read: false,
          created_at: new Date().toISOString(),
        };
        store.pushForegroundNotification(item);
      });
    }

    return { permission, tokenSynced: Boolean(token) };
  } catch (err) {
    console.warn('[WebPush] FCM sync skipped:', err);
    return { permission, tokenSynced: false };
  }
}

export async function unregisterAdminWebPush(): Promise<void> {
  if (typeof window === 'undefined') return;

  const savedToken = localStorage.getItem(WEB_PUSH_TOKEN_KEY);
  const admin = getCurrentAdminSession();

  try {
    if (savedToken || admin.id) {
      const supabase = createClient();
      const { error } = await supabase.rpc('unregister_push_token', {
        p_user_id: admin.id || null,
        p_token: savedToken || null,
      });
      if (error && admin.id) {
        await supabase.from('profiles').update({ fcm_token: '' }).eq('id', admin.id);
      }
    }
  } catch {
    // Ignore network error during logout
  }

  try {
    const fb = getFirebaseWebConfig();
    if (fb && (await isSupported()) && getApps().length > 0) {
      const messaging = getMessaging(getApp());
      await deleteToken(messaging).catch(() => {});
    }
  } catch {
    // Ignore
  }

  if (foregroundUnsub) {
    foregroundUnsub();
    foregroundUnsub = null;
  }
  localStorage.removeItem(WEB_PUSH_TOKEN_KEY);
}
