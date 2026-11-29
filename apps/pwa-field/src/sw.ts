/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

registerRoute(
  ({ url }) => /\/api\/v1\/.*/i.test(url.pathname) || /^https:\/\/.*\/api\/v1\/.*/i.test(url.href),
  new NetworkFirst({
    cacheName: 'api-cache',
    networkTimeoutSeconds: 5,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 60 * 60 * 24,
      }),
    ],
  }),
);

self.addEventListener('push', (event: PushEvent) => {
  let payload: any = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { message: event.data ? event.data.text() : 'Sinyal Darurat SOS!' };
  }

  const title = payload.officerName
    ? `🚨 DARURAT SOS: ${payload.officerName} (${payload.siteName || 'Pos'})`
    : '🚨 ALARM DARURAT SOS!';

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean; actions?: any[] } = {
    body: `${payload.division || 'Petugas'} membutuhkan bantuan segera!\nLokasi: ${payload.siteName || '-'}`,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'sos-emergency',
    renotify: true,
    requireInteraction: true,
    vibrate: [500, 200, 500, 200, 800],
    data: {
      url: '/validasi-patroli/',
      mapsUrl: payload.mapsUrl || null,
    },
    actions: [
      { action: 'open_map', title: 'Buka Lokasi' },
      { action: 'open_app', title: 'Buka Aplikasi' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const data = (event.notification.data || {}) as { url?: string; mapsUrl?: string | null };
  const targetUrl = event.action === 'open_map' && data.mapsUrl ? data.mapsUrl : data.url || '/validasi-patroli/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return (client as WindowClient).navigate(targetUrl);
          }
          return client;
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
