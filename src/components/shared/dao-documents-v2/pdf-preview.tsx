'use client';

import * as React from 'react';
import { ExternalLink, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Preparing,
  ZoomControls,
  scrollerOf,
  toPreviewError,
  useHorizontalAnchor,
  useViewportWidth,
  useZoomKeys,
  type PreviewError,
} from './preview-shared';

type PdfJs = typeof import('pdfjs-dist');
type PdfDoc = import('pdfjs-dist').PDFDocumentProxy;
type PdfPageProxy = import('pdfjs-dist').PDFPageProxy;

/**
 * pdf.js, loaded on first use, with its worker so parsing runs off the main thread. The worker is served from
 * public/ (scripts/copy-pdf-worker.mjs copies it from the installed package): Turbopack doesn't bundle it.
 */
let pdfjsPromise: Promise<PdfJs> | null = null;
function loadPdfJs() {
  pdfjsPromise ??= import('pdfjs-dist').then(pdfjs => {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    return pdfjs;
  });
  return pdfjsPromise;
}

/**
 * The most pixels one page's canvas may hold. iOS Safari draws nothing past 16.7 Mpx, and a 200-page file at
 * 300 % on a 2× screen would otherwise ask for gigabytes.
 */
const MAX_CANVAS_PIXELS = 16_777_216;
/** Fit never enlarges past this: a small page in a wide window stays readable instead of blurry-huge. */
const MAX_FIT = 2;

type Size = { w: number; h: number };
/** A page's size once turned by the reader's rotation (a quarter turn swaps width and height). */
const turned = (size: Size, rotation: number): Size => (rotation % 180 === 0 ? size : { w: size.h, h: size.w });

/**
 * Draws the PDF in the page with pdf.js. An <iframe> on a blob: URL depended on the browser's own PDF plugin: blank
 * or a download on phones, tablets and some managed browsers, and its load event fired even then, recording a read
 * of a document nobody saw. Here the read is recorded once the first page is actually drawn.
 *
 * Pages are drawn as they come near the viewport and released when far from it, so long tender files stay light.
 * Each drawn page carries pdf.js' text layer: the text can be selected, copied and found with Ctrl+F.
 */
export function PdfPreview({
  blob,
  title,
  onRendered,
  onError,
}: {
  blob: Blob;
  title: string;
  onRendered: () => void;
  onError: (e: PreviewError) => void;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const holders = React.useRef<(HTMLDivElement | null)[]>([]);
  const [pdfjs, setPdfjs] = React.useState<PdfJs | null>(null);
  const [pdf, setPdf] = React.useState<PdfDoc | null>(null);
  const [firstRaw, setFirstBase] = React.useState<Size | null>(null);
  // null = fit the width of the dialog
  const [zoom, setZoom] = React.useState<number | null>(null);
  // the reader's own rotation, on top of the one the file declares: scans often come in sideways
  const [rotation, setRotation] = React.useState(0);
  const firstBase = firstRaw && turned(firstRaw, rotation);
  const [current, setCurrent] = React.useState(1);
  const [pageInput, setPageInput] = React.useState('1');
  const reported = React.useRef(false);
  const errorRef = React.useRef(onError);
  React.useEffect(() => {
    errorRef.current = onError;
  });

  const { viewport, content: measured } = useViewportWidth(box);
  // no measurable width (no layout yet): an A4 page at a readable size rather than nothing
  const fitWidth = measured > 0 ? measured : 800;
  const fitScale = firstBase ? Math.min(fitWidth / firstBase.w, MAX_FIT) : 1;
  const effective = zoom ?? fitScale;

  React.useEffect(() => {
    let cancelled = false;
    let doc: PdfDoc | null = null;
    (async () => {
      try {
        const lib = await loadPdfJs();
        const bytes =
          typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Response(blob).arrayBuffer();
        doc = await lib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
        if (cancelled) return void doc.destroy();
        const first = await doc.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        if (cancelled) return;
        setPdfjs(lib);
        setFirstBase({ w: vp.width, h: vp.height });
        setPdf(doc);
      } catch (e) {
        if (!cancelled) errorRef.current(toPreviewError(e));
      }
    })();
    return () => {
      cancelled = true;
      void doc?.destroy();
    };
  }, [blob]);

  const firstDrawn = React.useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    onRendered();
  }, [onRendered]);

  const pageError = React.useCallback((e: unknown) => errorRef.current(toPreviewError(e)), []);

  // which page is at the top of the reading area, for "Page n / N"
  React.useEffect(() => {
    const scroller = root.current?.closest<HTMLElement>('[data-preview-scroller]');
    if (!scroller || !pdf) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const line = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
        // pages are in order: binary search the last one whose top is above the reading line
        let lo = 0;
        let hi = holders.current.length - 1;
        let found = 0;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const top = holders.current[mid]?.getBoundingClientRect().top ?? Infinity;
          if (top <= line) {
            found = mid;
            lo = mid + 1;
          } else hi = mid - 1;
        }
        setCurrent(found + 1);
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [pdf]);

  // the page field follows the page being read
  const [inputFor, setInputFor] = React.useState(current);
  if (inputFor !== current) {
    setInputFor(current);
    setPageInput(String(current));
  }

  // keep the page being read in place when the zoom changes
  const anchor = React.useRef<number | null>(null);
  const changeZoom = (z: number | null) => {
    anchor.current = current;
    setZoom(z);
  };
  const rotate = () => {
    anchor.current = current;
    setRotation(r => (r + 90) % 360);
  };
  React.useLayoutEffect(() => {
    if (anchor.current === null) return;
    holders.current[anchor.current - 1]?.scrollIntoView({ block: 'start' });
    anchor.current = null;
  }, [effective, rotation]);

  const scrollerRef = React.useMemo(
    () => ({
      get current() {
        return scrollerOf(root.current);
      },
    }),
    []
  );
  useHorizontalAnchor(scrollerRef, effective);
  useZoomKeys(scrollerRef, effective, changeZoom, !!pdf);

  // R turns the pages, like the zoom keys: only while the reading area (not a field) has the keyboard
  const rotateRef = React.useRef(rotate);
  React.useEffect(() => {
    rotateRef.current = rotate;
  });
  React.useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !pdf) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'r' && e.key !== 'R')) return;
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      rotateRef.current();
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [scrollerRef, pdf]);

  const goTo = (value: string) => {
    if (!pdf) return;
    const n = Math.min(pdf.numPages, Math.max(1, Math.round(Number(value)) || 1));
    setPageInput(String(n));
    holders.current[n - 1]?.scrollIntoView({ block: 'start' });
    setCurrent(n);
  };

  const openInTab = () => {
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const pages = pdf?.numPages ?? 0;
  return (
    // As wide as the widest page: the dialog's reading area is then the only scroller, so its horizontal scrollbar
    // sits at the bottom of the view (not after the last page) and arrows, Shift+wheel and swipes all move sideways.
    <div ref={root} className="flex min-h-full w-max min-w-full flex-col">
      {/* pinned to the visible width, so the controls never scroll away sideways */}
      <div
        className="sticky left-0 top-0 z-10 flex flex-wrap items-center gap-x-2 gap-y-1 border-b bg-card px-2 py-1 text-xs text-muted-foreground"
        style={viewport ? { width: viewport } : undefined}
      >
        {pdf ? (
          <form
            className="flex items-center gap-1"
            onSubmit={e => {
              e.preventDefault();
              goTo(pageInput);
            }}
          >
            <label htmlFor="pdf-page" className="px-1">
              Page
            </label>
            <Input
              id="pdf-page"
              inputMode="numeric"
              value={pageInput}
              onChange={e => setPageInput(e.target.value.replace(/\D/g, ''))}
              onBlur={() => goTo(pageInput)}
              onFocus={e => e.currentTarget.select()}
              className="h-8 w-14 px-1 text-center text-xs tabular-nums"
              aria-describedby="pdf-page-count"
            />
            <span id="pdf-page-count" className="whitespace-nowrap tabular-nums">
              sur {pages}
            </span>
          </form>
        ) : (
          <span className="px-1">PDF</span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <ZoomControls zoom={zoom} effective={effective} onZoom={changeZoom} disabled={!pdf} />
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={rotate}
            disabled={!pdf}
            aria-label={`Faire pivoter les pages d’un quart de tour${rotation ? ` (actuellement ${rotation}°)` : ''}`}
            title="Faire pivoter (R)"
          >
            <RotateCw />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={openInTab}
            aria-label="Ouvrir dans un nouvel onglet (lecteur PDF du navigateur)"
            title="Ouvrir dans un nouvel onglet"
          >
            <ExternalLink />
          </Button>
        </div>
      </div>
      <div ref={box} className="flex-1 space-y-3 p-2 sm:p-3" aria-label={title}>
        {!pdf && <Preparing label="PDF" />}
        {pdf &&
          pdfjs &&
          Array.from({ length: pages }, (_, i) => (
            <PdfPage
              key={i}
              ref={el => {
                holders.current[i] = el;
              }}
              pdfjs={pdfjs}
              pdf={pdf}
              pageNumber={i + 1}
              fitWidth={fitWidth}
              zoom={zoom}
              rotation={rotation}
              // until its own size is known, a page reserves the first page's
              guess={firstBase}
              onDrawn={i === 0 ? firstDrawn : undefined}
              onError={pageError}
            />
          ))}
      </div>
    </div>
  );
}

interface PdfPageProps {
  pdfjs: PdfJs;
  pdf: PdfDoc;
  pageNumber: number;
  fitWidth: number;
  zoom: number | null;
  rotation: number;
  guess: Size | null;
  onDrawn?: () => void;
  onError: (e: unknown) => void;
}

/** One page: drawn when it comes near the viewport, released (canvas and text emptied) when it goes far away. */
const PdfPage = React.forwardRef<HTMLDivElement, PdfPageProps>(function PdfPage(
  { pdfjs, pdf, pageNumber, fitWidth, zoom, rotation, guess, onDrawn, onError },
  ref
) {
  const holder = React.useRef<HTMLDivElement | null>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const text = React.useRef<HTMLDivElement>(null);
  // without IntersectionObserver every page is drawn at once
  const [near, setNear] = React.useState(() => pageNumber <= 2 || typeof IntersectionObserver === 'undefined');
  // the page's size at scale 1, to reserve its space before it's drawn (no jumping while scrolling)
  const [raw, setBase] = React.useState<Size | null>(null);
  const base = raw && turned(raw, rotation);

  // Asked for only once the page comes near: a 400-page annex would otherwise load every page in the worker as soon
  // as it opens. Until then the page reserves the first page's size (nearly always the same).
  React.useEffect(() => {
    if (!near || raw) return;
    let cancelled = false;
    pdf.getPage(pageNumber).then(
      page => {
        if (cancelled) return;
        const vp = page.getViewport({ scale: 1 });
        setBase({ w: vp.width, h: vp.height });
      },
      e => !cancelled && onError(e)
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, pageNumber, near, raw]);

  React.useEffect(() => {
    const el = holder.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return; // drawn at once (see `near`)
    const scroller = el.closest('[data-preview-scroller]');
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scroller,
      // draw a screen ahead, release three screens behind
      rootMargin: '150% 0px',
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const size = base ?? guess;
  const scale = size ? (zoom ?? Math.min(fitWidth / size.w, MAX_FIT)) : 1;

  React.useEffect(() => {
    const el = canvas.current;
    const layer = text.current;
    if (!el || !base) return;
    if (!near) {
      // free the bitmap: a drawn A4 page at 2× is ~15 MB; and the worker's parsed copy of the page
      el.width = 0;
      el.height = 0;
      if (layer) layer.replaceChildren();
      pdf.getPage(pageNumber).then(
        page => page.cleanup(),
        () => undefined
      );
      return;
    }
    let task: ReturnType<PdfPageProxy['render']> | null = null;
    let textLayer: InstanceType<PdfJs['TextLayer']> | null = null;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const turn = (page.rotate + rotation) % 360;
        const cssViewport = page.getViewport({ scale, rotation: turn });
        const ratio = window.devicePixelRatio || 1;
        const cap = Math.sqrt(MAX_CANVAS_PIXELS / (cssViewport.width * cssViewport.height));
        const vp = page.getViewport({ scale: scale * Math.min(ratio, cap), rotation: turn });
        el.width = Math.floor(vp.width);
        el.height = Math.floor(vp.height);
        task = page.render({ canvasContext: el.getContext('2d')!, viewport: vp });
        await task.promise;
        if (cancelled) return;
        onDrawn?.();
        // the text layer is a bonus (selection, Ctrl+F): its failure never fails the preview
        if (layer && pdfjs.TextLayer && typeof page.streamTextContent === 'function') {
          layer.replaceChildren();
          layer.style.setProperty('--scale-factor', String(scale));
          textLayer = new pdfjs.TextLayer({
            textContentSource: page.streamTextContent(),
            container: layer,
            viewport: cssViewport,
          });
          await textLayer.render().catch(() => undefined);
        }
      } catch (e) {
        // a re-render (zoom, resize, scrolled away) cancels the previous one: not an error
        if (!cancelled && (e as { name?: string })?.name !== 'RenderingCancelledException') onError(e);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
      textLayer?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, !!base, scale, rotation, pdf, pageNumber]);

  const w = size ? Math.floor(size.w * scale) : fitWidth;
  const h = size ? Math.floor(size.h * scale) : Math.floor(fitWidth * 1.414);
  return (
    <div
      ref={el => {
        holder.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      // design-token-ignore: a rendered PDF page is white paper whatever the theme
      className="sigao-pdf-page relative mx-auto bg-white shadow-sm ring-1 ring-black/5"
      style={{ width: w, height: h }}
      data-page={pageNumber}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Page ${pageNumber} sur ${pdf.numPages}`}
        style={{ width: w, height: h }}
        className="block"
      />
      <div ref={text} className="textLayer" />
    </div>
  );
});
