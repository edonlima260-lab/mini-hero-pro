/* Mini Hero Pro — Service Worker Notification & Background Update Handler */
const MHP_META_CACHE = 'mhp-notif-meta-v1';
const MHP_VERSION_KEY = '/__mhp_current_version__';

function parseSemver(raw) {
  if (!raw) return null;
  const m = String(raw).trim().match(/v?(\d+)\.(\d+)\.(\d+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isNewerSemver(current, candidate) {
  const cur = parseSemver(current);
  const next = parseSemver(candidate);
  if (!cur || !next) return false;
  if (next[0] !== cur[0]) return next[0] > cur[0];
  if (next[1] !== cur[1]) return next[1] > cur[1];
  return next[2] > cur[2];
}

async function saveTrackedVersion(version) {
  if (!version) return;
  try {
    const cache = await caches.open(MHP_META_CACHE);
    await cache.put(MHP_VERSION_KEY, new Response(String(version)));
  } catch {
    // ignore cache errors
  }
}

async function readTrackedVersion() {
  try {
    const cache = await caches.open(MHP_META_CACHE);
    const res = await cache.match(MHP_VERSION_KEY);
    if (!res) return null;
    return (await res.text()).trim() || null;
  } catch {
    return null;
  }
}

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'MHP_SYNC_VERSION' && typeof data.version === 'string') {
    event.waitUntil(saveTrackedVersion(data.version));
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const targetUrl = typeof notifData.url === 'string' ? notifData.url : '/';
  const shouldOpenUpdate = notifData.action === 'open_update';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if (shouldOpenUpdate) {
            client.postMessage({ type: 'MHP_OPEN_UPDATE_PROMPT' });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag !== 'mhp-check-updates') return;
  event.waitUntil(
    (async () => {
      try {
        const res = await fetch('/api/update-manifest?_bg=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) return;
        const manifest = await res.json();
        if (!manifest || !manifest.ok || !manifest.appVersion) return;

        const trackedVersion = await readTrackedVersion();
        if (trackedVersion && !isNewerSemver(trackedVersion, manifest.appVersion)) {
          return;
        }

        const title =
          manifest.releaseTitle || `Nova atualização ${manifest.appVersion} — Mini Hero Pro`;
        const body =
          (Array.isArray(manifest.highlights) && manifest.highlights[0]) ||
          manifest.releaseSummary ||
          'Novos arquivos e melhorias do jogo estão disponíveis. Toque para atualizar.';

        await self.registration.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'mhp-game-update',
          renotify: true,
          requireInteraction: true,
          data: { url: '/', action: 'open_update' },
        });
      } catch {
        // ignore offline background check errors
      }
    })(),
  );
});
