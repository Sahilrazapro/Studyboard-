export const PAGE_W = 1000; // logical width of every board
export const GRID = 40; // ruled / grid spacing in logical px

export const PALETTE = [
  { id: 'ink', name: 'Black / White', light: '#000000', dark: '#FFFFFF' },
  { id: 'red', name: 'Crimson Red', hex: '#DC143C' },
  { id: 'blue', name: 'Royal Blue', hex: '#2F5BEA' },
  { id: 'green', name: 'Emerald Green', hex: '#059669' },
  { id: 'orange', name: 'Amber Orange', hex: '#F59E0B' },
  { id: 'purple', name: 'Purple', hex: '#8B3FD9' },
  { id: 'teal', name: 'Teal', hex: '#0D9488' },
  { id: 'pink', name: 'Pink', hex: '#EC4899' },
];

export const PEN_W = [1.5, 2.5, 5]; // thin, medium, thick (default medium = 2.5)
export const HL_W = [10, 16, 26];
export const ER_W = [16, 30, 52];
export const SHAPES = ['line', 'rect', 'circle', 'triangle'];

export const colorHex = (id, theme) => {
  const c = PALETTE.find((p) => p.id === id) || PALETTE[0];
  return c.hex || (theme === 'dark' ? c.dark : c.light);
};
export const lineWidth = (tool, i) =>
  tool === 'highlighter' ? HL_W[i] : tool === 'eraser' ? ER_W[i] : PEN_W[i];

export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Quadratic Bezier midpoint smoothing for a whole polyline. */
export function strokePath(ctx, pts) {
  ctx.beginPath();
  if (pts.length === 1) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[0].x + 0.01, pts[0].y);
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const m = mid(pts[i], pts[i + 1]);
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
    }
    const l = pts[pts.length - 1];
    ctx.lineTo(l.x, l.y);
  }
  ctx.stroke();
}

/** Draws only the newest smoothed segment (used while the pen is moving). */
export function strokeLastSegment(ctx, pts) {
  const n = pts.length;
  if (n < 3) return;
  const a = pts[n - 3];
  const b = pts[n - 2];
  const c = pts[n - 1];
  const start = n === 3 ? a : mid(a, b);
  const end = mid(b, c);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.quadraticCurveTo(b.x, b.y, end.x, end.y);
  ctx.stroke();
}

/** Finishes the tail of a stroke drawn with strokeLastSegment. */
export function strokeTail(ctx, pts) {
  const n = pts.length;
  ctx.beginPath();
  if (n === 2) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
  } else if (n >= 3) {
    const m = mid(pts[n - 2], pts[n - 1]);
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
  } else {
    return;
  }
  ctx.stroke();
}

export function drawShape(ctx, type, a, b) {
  ctx.beginPath();
  if (type === 'line') {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  } else if (type === 'rect') {
    ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
  } else if (type === 'circle') {
    ctx.arc(a.x, a.y, Math.hypot(b.x - a.x, b.y - a.y), 0, Math.PI * 2);
  } else if (type === 'triangle') {
    ctx.moveTo((a.x + b.x) / 2, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(a.x, b.y);
    ctx.closePath();
  }
  ctx.stroke();
}

/**
 * Stack-based scanline flood fill on ImageData with colour tolerance.
 * Coordinates are in device pixels of the canvas. Returns true if pixels changed.
 */
export function floodFill(ctx, sx, sy, hex, alpha = 1, tol = 48) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  sx = Math.floor(sx);
  sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const [fr, fg, fb] = hexToRgb(hex);
  const fa = Math.round(alpha * 255);
  const si = (sy * w + sx) * 4;
  const tr = d[si], tg = d[si + 1], tb = d[si + 2], ta = d[si + 3];
  const seedClear = ta <= tol;
  const match = (i) => {
    const a = d[i + 3];
    if (seedClear) return a <= tol;
    return (
      Math.abs(d[i] - tr) <= tol &&
      Math.abs(d[i + 1] - tg) <= tol &&
      Math.abs(d[i + 2] - tb) <= tol &&
      Math.abs(a - ta) <= tol
    );
  };
  const seen = new Uint8Array(w * h);
  const stack = [sx, sy];
  let changed = false;
  while (stack.length) {
    const y = stack.pop();
    let x = stack.pop();
    let p = y * w + x;
    while (x >= 0 && !seen[p] && match(p * 4)) {
      x--;
      p--;
    }
    x++;
    p++;
    let up = false;
    let down = false;
    while (x < w && !seen[p] && match(p * 4)) {
      seen[p] = 1;
      const i = p * 4;
      d[i] = fr;
      d[i + 1] = fg;
      d[i + 2] = fb;
      d[i + 3] = fa;
      changed = true;
      if (y > 0) {
        const u = p - w;
        const m = !seen[u] && match(u * 4);
        if (m && !up) {
          stack.push(x, y - 1);
          up = true;
        } else if (!m) up = false;
      }
      if (y < h - 1) {
        const dn = p + w;
        const m = !seen[dn] && match(dn * 4);
        if (m && !down) {
          stack.push(x, y + 1);
          down = true;
        } else if (!m) down = false;
      }
      x++;
      p++;
    }
  }
  if (changed) ctx.putImageData(img, 0, 0);
  return changed;
}

/** Swaps pure black <-> pure white ink so adaptive "Black / White" strokes stay visible after a theme change. */
export function swapInk(canvas) {
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (r <= 10 && g <= 10 && b <= 10) {
      d[i] = d[i + 1] = d[i + 2] = 255;
    } else if (r >= 245 && g >= 245 && b >= 245) {
      d[i] = d[i + 1] = d[i + 2] = 0;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export const paperColor = (theme) => (theme === 'dark' ? '#1E1E1E' : '#FAF9F6');
export const lineColor = (theme) => (theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(30,60,100,0.18)');

/** Paints paper + ruled/grid lines into a canvas (used for PNG export). */
export function drawBackground(ctx, w, h, W, H, bg, theme) {
  ctx.save();
  ctx.fillStyle = paperColor(theme);
  ctx.fillRect(0, 0, w, h);
  if (bg === 'ruled' || bg === 'grid') {
    ctx.scale(w / W, h / H);
    ctx.strokeStyle = lineColor(theme);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let y = GRID; y < H; y += GRID) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    if (bg === 'grid') {
      for (let x = GRID; x < W; x += GRID) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

export const canvasToBlob = (canvas) =>
  new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- tiny IndexedDB key/value store for drawings ---------- */
const DB_NAME = 'studyboard';
const STORE = 'ink';
let dbPromise = null;
const openDb = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
const getDb = () => {
  if (!dbPromise) dbPromise = openDb();
  return dbPromise;
};
const run = async (mode, fn) => {
  try {
    const db = await getDb();
    return await new Promise((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
};
export const idbGet = (key) => run('readonly', (s) => s.get(key));
export const idbSet = (key, value) => run('readwrite', (s) => s.put(value, key));
