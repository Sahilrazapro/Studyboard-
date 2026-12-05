import { X } from 'lucide-react';

function Opt({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-11 rounded-xl border px-3 text-sm font-medium transition-transform active:scale-95 ${
        active
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-slate-300 bg-white text-slate-800 dark:border-neutral-600 dark:bg-neutral-800 dark:text-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

function Group({ title, children, cols = 2 }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{title}</h3>
      <div className={`grid gap-2 ${cols === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>{children}</div>
    </section>
  );
}

export default function SettingsModal({ prefs, set, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-[#FAF9F6] p-5 text-slate-900 shadow-2xl dark:bg-[#252525] dark:text-slate-100"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Settings</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-xl transition-transform hover:bg-black/5 active:scale-90 dark:hover:bg-white/10"
          >
            <X size={22} />
          </button>
        </div>

        <Group title="Toolbar position">
          {[
            ['top-center', 'Top center'],
            ['bottom-center', 'Bottom center'],
            ['bottom-left', 'Bottom left'],
            ['bottom-right', 'Bottom right'],
          ].map(([v, l]) => (
            <Opt key={v} active={prefs.anchor === v} onClick={() => set('anchor', v)}>
              {l}
            </Opt>
          ))}
        </Group>

        <Group title="Theme">
          <Opt active={prefs.theme === 'light'} onClick={() => set('theme', 'light')}>
            Warm paper
          </Opt>
          <Opt active={prefs.theme === 'dark'} onClick={() => set('theme', 'dark')}>
            Charcoal
          </Opt>
        </Group>

        <Group title="Scratchpad paper" cols={3}>
          {[
            ['plain', 'Plain'],
            ['ruled', 'Ruled'],
            ['grid', 'Grid'],
          ].map(([v, l]) => (
            <Opt key={v} active={prefs.bg === v} onClick={() => set('bg', v)}>
              {l}
            </Opt>
          ))}
        </Group>
      </div>
    </div>
  );
}
