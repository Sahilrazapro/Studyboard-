import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import zlib from 'node:zlib';

/* ---------- PWA files generated at build time (manifest, service worker, icons) ---------- */
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function makeIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const ax = 0.3 * size, ay = 0.7 * size, bx = 0.7 * size, by = 0.3 * size;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      let t = ((x - ax) * dx + (y - ay) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      const tip = Math.hypot(x - ax, y - ay);
      let rgb = [30, 30, 30];
      if (d < 0.065 * size) rgb = [250, 249, 246];
      if (tip < 0.075 * size) rgb = [37, 99, 235];
      const i = row + 1 + x * 4;
      raw[i] = rgb[0]; raw[i + 1] = rgb[1]; raw[i + 2] = rgb[2]; raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const manifest = {
  name: 'StudyBoard',
  short_name: 'StudyBoard',
  description: 'Free, ad-free scratchpad and PDF annotator for students.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  background_color: '#FAF9F6',
  theme_color: '#FAF9F6',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
};

const swSource = () => `
const CACHE = 'studyboard-${Date.now()}';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin && u.hostname !== 'cdnjs.cloudflare.com') return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = await c.match(r);
      const net = fetch(r)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
`;

const pwa = () => ({
  name: 'studyboard-pwa',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest) });
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource() });
    this.emitFile({ type: 'asset', fileName: 'icon-192.png', source: makeIcon(192) });
    this.emitFile({ type: 'asset', fileName: 'icon-512.png', source: makeIcon(512) });
  },
});

export default defineConfig({
  plugins: [react(), pwa()],
  build: { target: 'es2020' },
  esbuild: { target: 'es2020' },
  optimizeDeps: { esbuildOptions: { target: 'es2020' } },
});
