/* eslint-disable no-undef */
// Service Worker JageBabel Admin — Background Push Notifications (FCM / Web Push)
// Menampilkan notifikasi OS secara real-time saat tab browser ditutup / di background.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'JageBabel Admin', body: event.data.text() } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = (notif.title || data.title || 'JageBabel Admin').slice(0, 56);
  const body = (notif.body || data.body || 'Ada pembaruan baru di sistem JageBabel.').slice(0, 120);

  let link = data.link || '/laporan';
  if (!data.link) {
    if (data.report_id) link = `/laporan/${data.report_id}`;
    else if (data.campaign_id) link = `/donasi/${data.campaign_id}`;
    else if (data.news_id) link = `/berita/${data.news_id}`;
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon.png',
      badge: '/icon.png',
      tag: data.notification_id || data.type || 'jagebabel-push',
      renotify: true,
      requireInteraction: false,
      data: { link, ...data },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = (event.notification.data && event.notification.data.link) || '/laporan';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if (client.url.startsWith(self.location.origin)) {
            if ('navigate' in client) {
              client.navigate(targetUrl).catch(() => {});
            }
            return client.focus();
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
