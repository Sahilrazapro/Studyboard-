import { memo, useCallback, useEffect, useRef, useState } from 'react';
import CanvasBoard from './CanvasBoard.jsx';
import { PAGE_W } from './canvasHelpers.js';

function PageViewInner({ pdf, num, root, board, onCenter }) {
  const wrap = useRef(null);
  const cv = useRef(null);
  const [near, setNear] = useState(false);
  const [dims, setDims] = useState({ aspect: pdf.aspect, known: false });
  const getUnderlay = useCallback(() => cv.current, []);

  // Only pages near the viewport are rendered, so 300-page PDFs stay fast.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), {
      root: root.current,
      rootMargin: '70% 0px',
    });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, [root]);

  // Reports which page crosses the vertical centre of the pane.
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) onCenter(num);
      },
      { root: root.current, rootMargin: '-50% 0px -50% 0px' }
    );
    io.observe(wrap.current);
    return () => io.disconnect();
  }, [root, num, onCenter]);

  useEffect(() => {
    const c = cv.current;
    if (!near) {
      c.width = 0;
      c.height = 0;
      return undefined;
    }
    let dead = false;
    let task = null;
    (async () => {
      try {
        const page = await pdf.doc.getPage(num);
        if (dead) return;
        const base = page.getViewport({ scale: 1 });
        const scale = PAGE_W / base.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale: scale * dpr });
        setDims({ aspect: base.height / base.width, known: true });
        c.width = Math.floor(vp.width);
        c.height = Math.floor(vp.height);
        task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
        await task.promise;
      } catch {
        /* render cancelled or document closed */
      }
    })();
    return () => {
      dead = true;
      if (task) task.cancel();
    };
  }, [near, pdf, num]);

  return (
    <div
      ref={wrap}
      className="relative mx-auto mb-3 w-full max-w-[1400px] overflow-hidden bg-white shadow-md dark:bg-[#262626]"
      style={{ aspectRatio: `1 / ${dims.aspect}` }}
    >
      <canvas
        ref={cv}
        className="absolute inset-0 h-full w-full"
        style={{ filter: board.theme === 'dark' ? 'invert(0.88) hue-rotate(180deg)' : 'none' }}
      />
      {near && dims.known && (
        <CanvasBoard
          id={`pdf:${num}`}
          kind="pdf"
          W={PAGE_W}
          H={Math.round(PAGE_W * dims.aspect)}
          persistKey={`pdf:${pdf.fp}:${num}`}
          getUnderlay={getUnderlay}
          {...board}
        />
      )}
    </div>
  );
}

const PageView = memo(PageViewInner);

export default function PdfViewer({ pdf, root, board, onCenter }) {
  const pages = Array.from({ length: pdf.pages }, (_, i) => i + 1);
  return (
    <>
      {pages.map((n) => (
        <PageView key={`${pdf.fp}-${n}`} pdf={pdf} num={n} root={root} board={board} onCenter={onCenter} />
      ))}
    </>
  );
}
