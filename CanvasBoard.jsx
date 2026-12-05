import { memo, useEffect, useRef } from 'react';
import {
  GRID, SHAPES, colorHex, lineColor, lineWidth, dist, strokePath, strokeLastSegment,
  strokeTail, drawShape, floodFill, swapInk, drawBackground, canvasToBlob, idbGet, idbSet,
} from './canvasHelpers.js';

const MAX_STEPS = 30;
const MAX_PIXELS = 8e6;

function CanvasBoard({
  id, W, H, kind, theme, bg, tool, color, widthIdx, penMode, persistKey,
  getUnderlay, onRegister, onActivate, onHistory,
}) {
  const inkRef = useRef(null);
  const preRef = useRef(null);
  const P = useRef({});
  P.current = { tool, color, widthIdx, theme, bg };
  const cb = useRef({});
  cb.current = { onActivate, onHistory, getUnderlay };
  const hist = useRef({ list: [{ b: null, t: theme }], i: 0 });
  const inkTheme = useRef(theme);
  const queue = useRef(Promise.resolve());
  const S = useRef({ on: false, pid: null, pts: [], a: null, b: null, tool: 'pen' });

  const enqueue = (fn) => {
    queue.current = queue.current.then(fn).catch((e) => console.error(e));
    return queue.current;
  };
  const notify = () => {
    const h = hist.current;
    cb.current.onHistory(id, { canUndo: h.i > 0, canRedo: h.i < h.list.length - 1 });
  };
  const paint = async (blob) => {
    const c = inkRef.current;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    if (blob) {
      const bmp = await createImageBitmap(blob);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
    }
    ctx.restore();
  };
  const syncInk = async () => {
    if (inkTheme.current === P.current.theme) return false;
    swapInk(inkRef.current);
    inkTheme.current = P.current.theme;
    return true;
  };
  const snapshot = async () => ({ b: await canvasToBlob(inkRef.current), t: inkTheme.current });
  const commitNow = async () => {
    const e = await snapshot();
    const h = hist.current;
    h.list = h.list.slice(0, h.i + 1);
    h.list.push(e);
    if (h.list.length > MAX_STEPS + 1) h.list.shift();
    h.i = h.list.length - 1;
    notify();
    idbSet(persistKey, e);
  };
  const commit = () => enqueue(commitNow);
  const goto = async (ni) => {
    const h = hist.current;
    if (ni < 0 || ni >= h.list.length) return;
    h.i = ni;
    const e = h.list[ni];
    await paint(e.b);
    inkTheme.current = e.t;
    await syncInk();
    notify();
    idbSet(persistKey, await snapshot());
  };

  /* ---- mount: size canvases, load saved drawing, register imperative API ---- */
  useEffect(() => {
    const s = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MAX_PIXELS / (W * H)));
    // The ink layer is full resolution; the live-preview layer is lighter so drawing stays smooth.
    for (const [c, k] of [[inkRef.current, s], [preRef.current, Math.min(s, 1)]]) {
      c.width = Math.round(W * k);
      c.height = Math.round(H * k);
      c.getContext('2d').setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    }
    let dead = false;
    enqueue(async () => {
      const rec = await idbGet(persistKey);
      if (dead) return;
      if (rec && rec.b) {
        await paint(rec.b);
        inkTheme.current = rec.t || P.current.theme;
        hist.current = { list: [{ b: rec.b, t: inkTheme.current }], i: 0 };
      } else {
        await paint(null);
        inkTheme.current = P.current.theme;
        hist.current = { list: [{ b: null, t: inkTheme.current }], i: 0 };
      }
      await syncInk();
      notify();
    });
    onRegister(id, {
      undo: () => enqueue(() => goto(hist.current.i - 1)),
      redo: () => enqueue(() => goto(hist.current.i + 1)),
      clear: () =>
        enqueue(async () => {
          const c = inkRef.current;
          const ctx = c.getContext('2d');
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.restore();
          await commitNow();
        }),
      exportBlob: async () => {
        await queue.current;
        const ink = inkRef.current;
        const th = P.current.theme;
        const out = document.createElement('canvas');
        out.width = ink.width;
        out.height = ink.height;
        const ctx = out.getContext('2d');
        const under = cb.current.getUnderlay ? cb.current.getUnderlay() : null;
        if (under && under.width) {
          ctx.fillStyle = th === 'dark' ? '#1E1E1E' : '#FFFFFF';
          ctx.fillRect(0, 0, out.width, out.height);
          if (th === 'dark') ctx.filter = 'invert(0.88) hue-rotate(180deg)';
          ctx.drawImage(under, 0, 0, out.width, out.height);
          ctx.filter = 'none';
          ctx.globalCompositeOperation = th === 'dark' ? 'screen' : 'multiply';
        } else {
          drawBackground(ctx, out.width, out.height, W, H, kind === 'scratch' ? P.current.bg : 'plain', th);
        }
        ctx.drawImage(ink, 0, 0);
        return canvasToBlob(out);
      },
    });
    return () => {
      dead = true;
      onRegister(id, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H, persistKey]);

  /* ---- theme change: keep adaptive black/white ink visible ---- */
  useEffect(() => {
    enqueue(async () => {
      if (await syncInk()) idbSet(persistKey, await snapshot());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  /* ---- drawing ---- */
  const toPoint = (e) => {
    const r = preRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };
  const applyStyle = (ctx, t) => {
    const { color: col, theme: th, widthIdx: wi } = P.current;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidth(t, wi);
    ctx.strokeStyle = colorHex(col, th);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (t === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000000';
    } else if (t === 'highlighter') {
      ctx.globalAlpha = 0.35;
      ctx.globalCompositeOperation = th === 'dark' ? 'screen' : 'multiply';
    }
  };
  const clearPre = () => {
    const pre = preRef.current;
    const pc = pre.getContext('2d');
    pc.save();
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, pre.width, pre.height);
    pc.restore();
    pre.style.opacity = '1';
  };
  const drawPreview = (s) => {
    const pc = preRef.current.getContext('2d');
    clearPre();
    if (s.tool === 'highlighter') {
      preRef.current.style.opacity = '0.35';
      pc.save();
      applyStyle(pc, 'pen');
      pc.lineWidth = lineWidth('highlighter', P.current.widthIdx);
      strokePath(pc, s.pts);
      pc.restore();
    } else {
      pc.save();
      applyStyle(pc, s.tool);
      drawShape(pc, s.tool, s.a, s.b);
      pc.restore();
    }
  };
  const doFill = (p) =>
    enqueue(async () => {
      const c = inkRef.current;
      const sc = c.width / W;
      const { color: col, theme: th } = P.current;
      const ok = floodFill(c.getContext('2d'), p.x * sc, p.y * sc, colorHex(col, th), kind === 'pdf' ? 0.45 : 1, 48);
      if (ok) await commitNow();
    });

  const down = (e) => {
    if (!penMode || S.current.on) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    cb.current.onActivate(id);
    const p = toPoint(e);
    const t = P.current.tool;
    if (t === 'fill') {
      doFill(p);
      return;
    }
    preRef.current.setPointerCapture(e.pointerId);
    const s = S.current;
    s.on = true;
    s.pid = e.pointerId;
    s.pts = [p];
    s.a = p;
    s.b = p;
    s.tool = t;
    if (t === 'pen' || t === 'eraser') {
      const ctx = inkRef.current.getContext('2d');
      ctx.save();
      applyStyle(ctx, t);
      strokePath(ctx, s.pts); // dot for a simple tap
    } else if (t === 'highlighter') {
      drawPreview(s);
    }
  };
  const addPoint = (p) => {
    const s = S.current;
    const last = s.pts[s.pts.length - 1];
    if (s.tool === 'pen' || s.tool === 'eraser') {
      if (dist(p, last) < 0.5) return;
      s.pts.push(p);
      strokeLastSegment(inkRef.current.getContext('2d'), s.pts);
    } else if (s.tool === 'highlighter') {
      if (dist(p, last) < 1.5) return;
      s.pts.push(p);
      drawPreview(s);
    } else {
      s.b = p;
      drawPreview(s);
    }
  };
  const move = (e) => {
    const s = S.current;
    if (!s.on || e.pointerId !== s.pid) return;
    e.preventDefault();
    const native = e.nativeEvent;
    const list = native.getCoalescedEvents ? native.getCoalescedEvents() : [];
    (list.length ? list : [native]).forEach((ev) => addPoint(toPoint(ev)));
  };
  const finish = (e, cancelled) => {
    const s = S.current;
    if (!s.on || e.pointerId !== s.pid) return;
    s.on = false;
    const ink = inkRef.current.getContext('2d');
    let changed = false;
    if (s.tool === 'pen' || s.tool === 'eraser') {
      strokeTail(ink, s.pts);
      ink.restore();
      changed = true;
    } else if (s.tool === 'highlighter') {
      ink.save();
      applyStyle(ink, 'highlighter');
      strokePath(ink, s.pts);
      ink.restore();
      changed = true;
    } else if (SHAPES.includes(s.tool) && !cancelled && dist(s.a, s.b) > 2) {
      ink.save();
      applyStyle(ink, s.tool);
      drawShape(ink, s.tool, s.a, s.b);
      ink.restore();
      changed = true;
    }
    clearPre();
    if (changed) commit();
  };

  return (
    <div className="absolute inset-0">
      {kind === 'scratch' && bg !== 'plain' && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <pattern id={`pat-${id}`} width={GRID} height={GRID} patternUnits="userSpaceOnUse">
              <path d={`M0 ${GRID}H${GRID}`} stroke={lineColor(theme)} strokeWidth="1.2" fill="none" />
              {bg === 'grid' && <path d={`M${GRID} 0V${GRID}`} stroke={lineColor(theme)} strokeWidth="1.2" fill="none" />}
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#pat-${id})`} />
        </svg>
      )}
      <canvas
        ref={inkRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={kind === 'pdf' ? { mixBlendMode: theme === 'dark' ? 'screen' : 'multiply' } : undefined}
      />
      <canvas
        ref={preRef}
        className="absolute inset-0 h-full w-full"
        style={{
          touchAction: penMode ? 'none' : 'auto',
          pointerEvents: penMode ? 'auto' : 'none',
          cursor: penMode ? 'crosshair' : 'default',
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}

export default memo(CanvasBoard);
