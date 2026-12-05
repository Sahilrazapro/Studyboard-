import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Sun, Moon, FilePlus2, Loader2, FileText } from 'lucide-react';
import { getDocument, GlobalWorkerOptions, version } from 'pdfjs-dist';
import CanvasBoard from './CanvasBoard.jsx';
import FloatingToolbar from './FloatingToolbar.jsx';
import SettingsModal from './SettingsModal.jsx';
import PdfViewer from './PdfViewer.jsx';
import { PAGE_W, downloadBlob } from './canvasHelpers.js';

// Worker loaded from CDN so the bundler never has to resolve it.
GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.js`;

const SCRATCH_H = 2000;
const KEY = 'studyboard.prefs.v1';
const DEFAULTS = {
  theme: 'light', anchor: 'bottom-center', bg: 'ruled', tool: 'pen', color: 'ink',
  width: 1, penMode: true, collapsed: false, mode: 'scratch', split: false, ratio: 0.5,
};
const loadPrefs = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULTS;
  }
};

export default function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const set = useCallback((k, v) => setPrefs((p) => ({ ...p, [k]: v })), []);
  const dark = prefs.theme === 'dark';

  const [pdf, setPdf] = useState(null);
  const pdfRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [hist, setHist] = useState({});
  const [activeId, setActiveId] = useState(null);
  const [centerPage, setCenterPage] = useState(1);
  const [wide, setWide] = useState(() => window.innerWidth >= 768);
  const boards = useRef(new Map());
  const fileRef = useRef(null);
  const mainRef = useRef(null);
  const pdfRoot = useRef(null);
  const scratchRoot = useRef(null);
  const dragging = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable */
    }
    document.documentElement.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#1E1E1E' : '#FAF9F6');
  }, [prefs, dark]);

  useEffect(() => {
    const f = () => setWide(window.innerWidth >= 768);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const onRegister = useCallback((id, api) => {
    if (api) boards.current.set(id, api);
    else {
      boards.current.delete(id);
      setHist((s) => {
        if (!(id in s)) return s;
        const n = { ...s };
        delete n[id];
        return n;
      });
    }
  }, []);
  const onActivate = useCallback((id) => setActiveId(id), []);
  const onHistory = useCallback((id, h) => setHist((s) => ({ ...s, [id]: h })), []);

  const showPdf = prefs.split || prefs.mode === 'pdf';
  const showScratch = prefs.split || prefs.mode === 'scratch';

  // Which board the toolbar's undo / redo / clear / export act on.
  let target;
  if (activeId === 'scratch' && showScratch) target = 'scratch';
  else if (activeId && activeId.startsWith('pdf:') && showPdf && pdf) target = activeId;
  else target = prefs.mode === 'pdf' && pdf ? `pdf:${centerPage}` : 'scratch';
  const h = hist[target] || { canUndo: false, canRedo: false };
  const call = (m) => {
    const api = boards.current.get(target);
    if (api) api[m]();
  };

  const exportPng = async () => {
    const api = boards.current.get(target);
    if (!api) return;
    const blob = await api.exportBlob();
    if (blob) downloadBlob(blob, target === 'scratch' ? 'scratchpad.png' : `page-${target.split(':')[1]}.png`);
  };

  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const data = new Uint8Array(await f.arrayBuffer());
      const doc = await getDocument({ data }).promise;
      const first = await doc.getPage(1);
      const vp = first.getViewport({ scale: 1 });
      if (pdfRef.current) pdfRef.current.doc.destroy();
      const next = {
        doc,
        fp: (doc.fingerprints && doc.fingerprints[0]) || `${f.name}-${f.size}`,
        pages: doc.numPages,
        aspect: vp.height / vp.width,
      };
      pdfRef.current = next;
      setPdf(next);
      setCenterPage(1);
      setActiveId(null);
      if (!prefs.split) set('mode', 'pdf');
    } catch {
      setNotice('Couldn’t open that file. Choose a PDF that isn’t password-protected.');
    } finally {
      setBusy(false);
    }
  };

  /* split divider */
  const dragMove = (e) => {
    if (!dragging.current || !mainRef.current) return;
    const r = mainRef.current.getBoundingClientRect();
    const v = wide ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    set('ratio', Math.min(0.75, Math.max(0.25, v)));
  };

  const board = useMemo(
    () => ({
      theme: prefs.theme, tool: prefs.tool, color: prefs.color, widthIdx: prefs.width,
      penMode: prefs.penMode, onRegister, onActivate, onHistory,
    }),
    [prefs.theme, prefs.tool, prefs.color, prefs.width, prefs.penMode, onRegister, onActivate, onHistory]
  );
  const touchAction = prefs.penMode ? 'none' : 'pan-x pan-y pinch-zoom';
  const paneCls = 'relative min-h-0 min-w-0 overflow-auto overscroll-contain';
  const firstFlex = prefs.split ? { flex: `0 0 ${prefs.ratio * 100}%` } : { flex: '1 1 0' };
  const iconBtn =
    'grid h-12 w-12 place-items-center rounded-full bg-white text-slate-800 shadow-lg ring-1 ring-black/10 transition-transform active:scale-90 dark:bg-neutral-800 dark:text-slate-100 dark:ring-white/15';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#ECE9E1] text-slate-900 dark:bg-[#141414] dark:text-slate-100">
      <main ref={mainRef} className={`flex h-full w-full ${wide ? 'flex-row' : 'flex-col'}`}>
        {showPdf && (
          <section ref={pdfRoot} className={paneCls} style={{ ...firstFlex, touchAction }}>
            <div className="px-3 pb-32 pt-16">
              {pdf ? (
                <PdfViewer pdf={pdf} root={pdfRoot} board={board} onCenter={setCenterPage} />
              ) : (
                <div className="mx-auto mt-24 flex max-w-xs flex-col items-center gap-3 text-center text-slate-500 dark:text-slate-400">
                  <FileText size={44} strokeWidth={1.6} />
                  <p>No PDF open. Tap the file button to import one from your device.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {prefs.split && (
          <div
            role="separator"
            aria-orientation={wide ? 'vertical' : 'horizontal'}
            onPointerDown={(e) => {
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={dragMove}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
            className={`z-10 grid shrink-0 touch-none place-items-center bg-slate-300 dark:bg-neutral-700 ${
              wide ? 'w-4 cursor-col-resize' : 'h-4 cursor-row-resize'
            }`}
          >
            <span className={`rounded-full bg-slate-500 dark:bg-neutral-400 ${wide ? 'h-10 w-1' : 'h-1 w-10'}`} />
          </div>
        )}

        {showScratch && (
          <section
            ref={scratchRoot}
            className={paneCls}
            style={{ flex: '1 1 0', touchAction }}
          >
            <div className="px-3 pb-32 pt-16">
              <div
                className="relative mx-auto w-full max-w-[1400px] shadow-md"
                style={{
                  aspectRatio: `${PAGE_W} / ${SCRATCH_H}`,
                  background: dark ? '#1E1E1E' : '#FAF9F6',
                }}
              >
                <CanvasBoard
                  id="scratch"
                  kind="scratch"
                  W={PAGE_W}
                  H={SCRATCH_H}
                  bg={prefs.bg}
                  persistKey="scratch"
                  {...board}
                />
              </div>
            </div>
          </section>
        )}
      </main>

      {/* gear + theme, outside the canvas */}
      <div className="fixed left-3 top-3 z-50 flex gap-2">
        <button type="button" aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)} className={iconBtn}>
          <Settings size={22} />
        </button>
        <button
          type="button"
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          title="Theme"
          onClick={() => set('theme', dark ? 'light' : 'dark')}
          className={iconBtn}
        >
          {dark ? <Sun size={22} /> : <Moon size={22} />}
        </button>
      </div>

      {/* PDF import FAB — always in the corner opposite the toolbar */}
      <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={onFile} />
      <button
        type="button"
        aria-label="Import PDF"
        title="Import PDF"
        disabled={busy}
        onClick={() => fileRef.current && fileRef.current.click()}
        className={`fixed bottom-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-blue-600 text-white shadow-xl transition-transform active:scale-90 disabled:opacity-70 ${
          prefs.anchor === 'bottom-right' ? 'left-4' : 'right-4'
        }`}
      >
        {busy ? <Loader2 size={26} className="animate-spin" /> : <FilePlus2 size={26} />}
      </button>

      <FloatingToolbar
        prefs={prefs}
        set={set}
        canUndo={h.canUndo}
        canRedo={h.canRedo}
        onUndo={() => call('undo')}
        onRedo={() => call('redo')}
        onClear={() => setConfirmClear(true)}
        onExport={exportPng}
      />

      {notice && (
        <div role="status" className="fixed left-1/2 top-20 z-50 w-[90vw] max-w-sm -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-center text-sm text-white shadow-xl">
          {notice}
        </div>
      )}

      {settingsOpen && <SettingsModal prefs={prefs} set={set} onClose={() => setSettingsOpen(false)} />}

      {confirmClear && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" onClick={() => setConfirmClear(false)} role="presentation">
          <div
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-[#FAF9F6] p-5 text-slate-900 shadow-2xl dark:bg-[#252525] dark:text-slate-100"
          >
            <h2 className="mb-1 text-lg font-semibold">Clear this page?</h2>
            <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
              All drawings on the current page will be removed. You can still undo it.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-11 rounded-xl border border-slate-300 font-medium transition-transform active:scale-95 dark:border-neutral-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  call('clear');
                  setConfirmClear(false);
                }}
                className="min-h-11 rounded-xl bg-red-600 font-medium text-white transition-transform active:scale-95"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
