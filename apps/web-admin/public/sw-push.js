/* Service Worker for Web Admin Background SOS Push Notifications */
self.addEventListener('push', function (event) {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { message: event.data ? event.data.text() : 'Sinyal Darurat SOS!' };
  }

  const title = payload.officerName
    ? `🚨 DARURAT SOS: ${payload.officerName} (${payload.siteName || 'Pos'})`
    : '🚨 ALARM DARURAT SOS!';

  const options = {
    body: `${payload.division || 'Petugas'} membutuhkan bantuan segera!\nLokasi: ${payload.siteName || '-'}`,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'sos-emergency',
    renotify: true,
    requireInteraction: true,
    vibrate: [500, 200, 500, 200, 800],
    data: {
      url: '/emergency',
      mapsUrl: payload.mapsUrl || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/emergency';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    }),
  );
});
