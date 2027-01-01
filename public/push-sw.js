/* Grow-Life Healthcare Background Push & Lock-Screen Alerts Worker */
/* global self, clients */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Grow-Life Care Alert',
    body: 'You have an urgent healthcare update.',
    category: 'reminder',
    url: '/?tab=overview',
    tag: 'grow-life-alert',
    requireInteraction: false,
    vibrate: [180, 90, 180],
    data: {},
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) {
        payload.body = text;
      }
    }
  }

  const isHighPriority =
    payload.category === 'medication' ||
    payload.category === 'tracking' ||
    payload.category === 'chat' ||
    Boolean(payload.requireInteraction);

  const options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || `grow-life-${payload.category || 'alert'}`,
    renotify: true,
    requireInteraction: isHighPriority,
    vibrate: Array.isArray(payload.vibrate) ? payload.vibrate : [200, 100, 200, 100, 280],
    timestamp: Date.now(),
    data: {
      url: payload.url || '/?tab=overview',
      category: payload.category || 'reminder',
      visitId: payload.visitId || payload.data?.visitId || null,
      roomId: payload.roomId || payload.data?.roomId || null,
      staffId: payload.staffId || payload.data?.staffId || null,
      notificationId: payload.notificationId || payload.data?.notificationId || null,
    },
    actions: [
      {
        action: 'open',
        title:
          payload.category === 'medication'
            ? 'Log Dose'
            : payload.category === 'chat'
              ? 'Reply'
              : payload.category === 'tracking'
                ? 'Track Live'
                : 'Open Grow-Life',
      },
    ],
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'GROW_LIFE_PUSH_CLICK',
            payload: data,
          });
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
