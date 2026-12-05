import {
  Hand, PenLine, Highlighter, Eraser, PaintBucket, Slash, Square, Circle, Triangle,
  Undo2, Redo2, Trash2, Download, FileText, NotebookPen, Columns2, Minimize2, PenTool,
} from 'lucide-react';
import { PALETTE, colorHex } from './canvasHelpers.js';

export const ANCHOR_CLASS = {
  'top-center': 'top-3 left-1/2 -translate-x-1/2',
  'bottom-center': 'bottom-3 left-1/2 -translate-x-1/2',
  'bottom-left': 'bottom-3 left-3',
  'bottom-right': 'bottom-3 right-3',
};

const TOOLS = [
  ['pen', PenLine, 'Pen'],
  ['highlighter', Highlighter, 'Highlighter'],
  ['eraser', Eraser, 'Eraser'],
  ['fill', PaintBucket, 'Fill'],
  ['line', Slash, 'Line'],
  ['rect', Square, 'Rectangle'],
  ['circle', Circle, 'Circle'],
  ['triangle', Triangle, 'Triangle'],
];

function IconBtn({ icon: Icon, label, active, disabled, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-transform active:scale-90 disabled:opacity-35 ${
        active
          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-neutral-700'
      }`}
    >
      <Icon size={22} strokeWidth={2.2} />
    </button>
  );
}

const Divider = () => <span className="mx-0.5 h-7 w-px shrink-0 bg-slate-300 dark:bg-neutral-600" />;

export default function FloatingToolbar({ prefs, set, canUndo, canRedo, onUndo, onRedo, onClear, onExport }) {
  const { anchor, collapsed, penMode, tool, color, width, theme, mode, split } = prefs;
  const pos = ANCHOR_CLASS[anchor] || ANCHOR_CLASS['bottom-center'];
  const maxW =
    anchor === 'top-center'
      ? 'max-w-[calc(100vw-13rem)]'
      : anchor === 'bottom-center'
        ? 'max-w-[calc(100vw-10rem)]'
        : 'max-w-[calc(100vw-6.5rem)]';

  if (collapsed) {
    return (
      <button
        type="button"
        aria-label="Expand toolbar"
        title="Expand toolbar"
        onClick={() => set('collapsed', false)}
        className={`fixed z-40 ${pos} grid h-14 w-14 place-items-center rounded-full bg-white text-slate-900 shadow-xl ring-1 ring-black/10 transition-transform active:scale-90 dark:bg-neutral-800 dark:text-white dark:ring-white/15`}
      >
        <PenTool size={26} strokeWidth={2.2} />
      </button>
    );
  }

  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      className={`no-scrollbar fixed z-40 ${pos} ${maxW} flex items-center gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-black/10 dark:bg-neutral-800 dark:ring-white/15`}
    >
      {/* Manual Scroll/Zoom vs Pen switch */}
      <div className="flex shrink-0 rounded-xl bg-slate-200 p-0.5 dark:bg-neutral-700">
        <button
          type="button"
          aria-label="Scroll and zoom mode"
          title="Scroll / Zoom"
          aria-pressed={!penMode}
          onClick={() => set('penMode', false)}
          className={`grid h-11 w-12 place-items-center rounded-[10px] transition-transform active:scale-90 ${
            !penMode ? 'bg-amber-400 text-slate-900' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Hand size={22} strokeWidth={2.4} />
        </button>
        <button
          type="button"
          aria-label="Pen mode"
          title="Pen"
          aria-pressed={penMode}
          onClick={() => set('penMode', true)}
          className={`grid h-11 w-12 place-items-center rounded-[10px] transition-transform active:scale-90 ${
            penMode ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <PenLine size={22} strokeWidth={2.4} />
        </button>
      </div>
      <Divider />

      {TOOLS.map(([id, Icon, label]) => (
        <IconBtn key={id} icon={Icon} label={label} active={tool === id} onClick={() => set('tool', id)} />
      ))}

      <button
        type="button"
        aria-label="Stroke thickness"
        title="Thickness"
        onClick={() => set('width', (width + 1) % 3)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-700 transition-transform hover:bg-slate-100 active:scale-90 dark:text-slate-200 dark:hover:bg-neutral-700"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r={[3, 5.5, 9][width]} fill="currentColor" />
        </svg>
      </button>
      <Divider />

      {PALETTE.map((c) => {
        const hex = colorHex(c.id, theme);
        const on = color === c.id;
        return (
          <button
            key={c.id}
            type="button"
            aria-label={c.name}
            title={c.name}
            aria-pressed={on}
            onClick={() => set('color', c.id)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-transform active:scale-90"
          >
            <span
              className={`block h-7 w-7 rounded-full border border-black/25 dark:border-white/30 ${
                on ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white dark:ring-offset-neutral-800' : ''
              }`}
              style={{ background: hex }}
            />
          </button>
        );
      })}
      <Divider />

      <IconBtn icon={Undo2} label="Undo" disabled={!canUndo} onClick={onUndo} />
      <IconBtn icon={Redo2} label="Redo" disabled={!canRedo} onClick={onRedo} />
      <IconBtn icon={Trash2} label="Clear page" onClick={onClear} />
      <IconBtn icon={Download} label="Export PNG" onClick={onExport} />
      <Divider />

      <IconBtn
        icon={mode === 'pdf' ? NotebookPen : FileText}
        label={mode === 'pdf' ? 'Show scratchpad' : 'Show PDF'}
        disabled={split}
        onClick={() => set('mode', mode === 'pdf' ? 'scratch' : 'pdf')}
      />
      <IconBtn icon={Columns2} label="Split screen" active={split} onClick={() => set('split', !split)} />
      <IconBtn icon={Minimize2} label="Collapse toolbar" onClick={() => set('collapsed', true)} />
    </div>
  );
}
