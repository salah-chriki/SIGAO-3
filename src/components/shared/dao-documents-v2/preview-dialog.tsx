'use client';

import * as React from 'react';
import { Download, ExternalLink, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { createAuthHeaders } from '@/lib/auth-utils';
import { cn } from '@/lib/utils';
import type { DossierDocument } from './use-dao-documents';
import { KIND_LABEL, canPreview, formatDate, formatSize, kindOf } from './file-kinds';

export async function fetchFile(doc: DossierDocument): Promise<Blob> {
  const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/download`, {
    credentials: 'include',
    headers: createAuthHeaders(),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.blob();
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Shows a document in the page (PDF, image, Word, Excel; decision 8) and reports when its content is actually on
 * screen, which is what records the read. Old formats (.doc, .xls) can't be shown: downloading them is the read.
 */
export function PreviewDialog({
  doc,
  readRequired,
  onRead,
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  /** the viewer must read this piece: say so when it's recorded */
  readRequired: boolean;
  onRead: (how: 'viewed' | 'downloaded') => void;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const kind = kindOf(doc.name, doc.type);
  const [blob, setBlob] = React.useState<Blob | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [shown, setShown] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    if (!canPreview(kind)) return;
    fetchFile(doc)
      .then(b => !cancelled && setBlob(b))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [doc, kind]);

  const rendered = React.useCallback(() => {
    setShown(true);
    onRead('viewed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = async () => {
    setDownloading(true);
    try {
      saveBlob(blob ?? (await fetchFile(doc)), doc.name);
      onRead('downloaded');
      setShown(true);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col" onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader>
        <DialogTitle className="break-words pr-6 [overflow-wrap:anywhere]">{doc.name}</DialogTitle>
        <DialogDescription>
          {KIND_LABEL[kind]} · {formatSize(doc.size)}
          {doc.uploaderName && ` · déposé par ${doc.uploaderName}`}
          {(doc.fileVersion ?? 1) > 1
            ? ` · version ${doc.fileVersion}${doc.updatedAt ? `, remplacée le ${formatDate(doc.updatedAt)}` : ''}`
            : doc.updatedAt && ` le ${formatDate(doc.updatedAt)}`}
          {readRequired && shown && ' · enregistré comme lu'}
        </DialogDescription>
      </DialogHeader>
      <div
        tabIndex={0}
        role="region"
        aria-label={`Contenu de ${doc.name}`}
        className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {failed && (
          <p className="p-6 text-sm text-destructive">L’aperçu n’a pas pu être affiché. Téléchargez le fichier pour le lire.</p>
        )}
        {!failed && canPreview(kind) && !blob && <Preparing label={KIND_LABEL[kind]} />}
        {!failed && blob && kind === 'pdf' && (
          <PdfPreview blob={blob} title={doc.name} onRendered={rendered} onError={() => setFailed(true)} />
        )}
        {!failed && blob && kind === 'image' && <ImagePreview blob={blob} alt={doc.name} onRendered={rendered} />}
        {!failed && blob && kind === 'word' && <WordPreview blob={blob} onRendered={rendered} onError={() => setFailed(true)} />}
        {!failed && blob && kind === 'excel' && <ExcelPreview blob={blob} onRendered={rendered} onError={() => setFailed(true)} />}
        {!canPreview(kind) && (
          <div className="p-6 text-sm">
            <p className="font-medium">Aperçu impossible pour le format {KIND_LABEL[kind]}.</p>
            <p className="mt-1 text-muted-foreground">
              Téléchargez le fichier pour l’ouvrir dans Word ou Excel
              {readRequired && ' : le téléchargement l’enregistre comme lu'}. Pour éviter ce cas, demandez un .docx, un .xlsx ou
              un PDF.
            </p>
          </div>
        )}
      </div>
      <DialogFooter>
        <Button variant={canPreview(kind) && !failed ? 'outline' : 'default'} onClick={download} disabled={downloading}>
          {downloading ? <Loader2 className="animate-spin" /> : <Download />} Télécharger
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function Preparing({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Préparation de l’aperçu {label}…
    </p>
  );
}

function useObjectUrl(blob: Blob) {
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

type PdfDoc = import('pdfjs-dist').PDFDocumentProxy;

/**
 * pdf.js, loaded on first use, with its worker so parsing runs off the main thread. The worker is served from
 * public/ (scripts/copy-pdf-worker.mjs copies it from the installed package): Turbopack doesn't bundle it.
 */
async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  return pdfjs;
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

/**
 * Draws the PDF in the page with pdf.js. An <iframe> on a blob: URL depended on the browser's own PDF plugin: blank
 * or a download on phones, tablets and some managed browsers, and its load event fired even then, recording a read
 * of a document nobody saw. Here the read is recorded once the first page is actually drawn.
 */
function PdfPreview({
  blob,
  title,
  onRendered,
  onError,
}: {
  blob: Blob;
  title: string;
  onRendered: () => void;
  onError: () => void;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = React.useState<PdfDoc | null>(null);
  const [width, setWidth] = React.useState(0);
  // null = fit the width of the dialog
  const [zoom, setZoom] = React.useState<number | null>(null);
  const reported = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    let doc: PdfDoc | null = null;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const bytes = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Response(blob).arrayBuffer();
        doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
        if (cancelled) return void doc.destroy();
        setPdf(doc);
      } catch {
        if (!cancelled) onError();
      }
    })();
    return () => {
      cancelled = true;
      void doc?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  // the available width, so "fit" follows the dialog when the window is resized. Measured once directly too: a
  // background tab gets no ResizeObserver callbacks, and the pages would never be drawn.
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const style = getComputedStyle(el);
    setWidth(Math.floor(el.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)));
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const firstDrawn = React.useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    onRendered();
  }, [onRendered]);

  const step = (dir: 1 | -1) => {
    const current = zoom ?? 1;
    const next = dir > 0 ? ZOOMS.find(z => z > current + 0.01) : [...ZOOMS].reverse().find(z => z < current - 0.01);
    if (next) setZoom(next);
  };

  const openInTab = () => {
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 border-b bg-card px-2 py-1 text-xs text-muted-foreground">
        <span className="px-1">{pdf ? `${pdf.numPages} page${pdf.numPages > 1 ? 's' : ''}` : 'PDF'}</span>
        <div className="ml-auto flex items-center gap-1" role="group" aria-label="Zoom">
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => step(-1)} disabled={!pdf || (zoom ?? 1) <= ZOOMS[0]} aria-label="Réduire" title="Réduire">
            <ZoomOut />
          </Button>
          <span className="w-12 text-center tabular-nums" aria-live="polite">
            {zoom === null ? 'Ajusté' : `${Math.round(zoom * 100)} %`}
          </span>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => step(1)} disabled={!pdf || (zoom ?? 1) >= ZOOMS[ZOOMS.length - 1]} aria-label="Agrandir" title="Agrandir">
            <ZoomIn />
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setZoom(null)} disabled={!pdf || zoom === null}>
            Ajuster
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={openInTab} aria-label="Ouvrir dans un nouvel onglet" title="Ouvrir dans un nouvel onglet">
            <ExternalLink />
          </Button>
        </div>
      </div>
      <div ref={box} className="flex-1 space-y-3 p-2 sm:p-3" aria-label={title}>
        {!pdf && <Preparing label="PDF" />}
        {pdf &&
          Array.from({ length: pdf.numPages }, (_, i) => (
            <PdfPage
              key={i}
              pdf={pdf}
              pageNumber={i + 1}
              // no measurable width (no layout yet): an A4 page at a readable size rather than nothing
              fitWidth={width > 0 ? width : 800}
              zoom={zoom}
              onDrawn={i === 0 ? firstDrawn : undefined}
              onError={onError}
            />
          ))}
      </div>
    </div>
  );
}

/** One page, drawn when it comes near the viewport, so a 200-page tender file doesn't draw everything at once. */
function PdfPage({
  pdf,
  pageNumber,
  fitWidth,
  zoom,
  onDrawn,
  onError,
}: {
  pdf: PdfDoc;
  pageNumber: number;
  fitWidth: number;
  zoom: number | null;
  onDrawn?: () => void;
  onError: () => void;
}) {
  const holder = React.useRef<HTMLDivElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = React.useState(pageNumber <= 2);
  // the page's size at scale 1, to reserve its space before it's drawn (no jumping while scrolling)
  const [base, setBase] = React.useState<{ w: number; h: number } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    pdf.getPage(pageNumber).then(
      page => {
        if (cancelled) return;
        const vp = page.getViewport({ scale: 1 });
        setBase({ w: vp.width, h: vp.height });
      },
      () => !cancelled && onError()
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, pageNumber]);

  React.useEffect(() => {
    if (visible || !holder.current) return;
    if (typeof IntersectionObserver === 'undefined') return void setVisible(true);
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true), { rootMargin: '600px 0px' });
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, [visible]);

  const scale = base ? (zoom ?? Math.min(fitWidth / base.w, 2)) : 1;

  React.useEffect(() => {
    if (!visible || !base || !canvas.current) return;
    let task: ReturnType<import('pdfjs-dist').PDFPageProxy['render']> | null = null;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvas.current) return;
        const ratio = window.devicePixelRatio || 1;
        const vp = page.getViewport({ scale: scale * ratio });
        const el = canvas.current;
        el.width = Math.floor(vp.width);
        el.height = Math.floor(vp.height);
        task = page.render({ canvasContext: el.getContext('2d')!, viewport: vp });
        await task.promise;
        if (!cancelled) onDrawn?.();
      } catch (e) {
        // a re-render (zoom, resize) cancels the previous one: not an error
        if (!cancelled && (e as { name?: string })?.name !== 'RenderingCancelledException') onError();
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, base, scale, pdf, pageNumber]);

  const w = base ? Math.floor(base.w * scale) : fitWidth;
  const h = base ? Math.floor(base.h * scale) : Math.floor(fitWidth * 1.414);
  return (
    // design-token-ignore: a rendered PDF page is white paper whatever the theme
    <div ref={holder} className="mx-auto bg-white shadow-sm ring-1 ring-black/5" style={{ width: w, height: h }}>
      <canvas ref={canvas} role="img" aria-label={`Page ${pageNumber} sur ${pdf.numPages}`} style={{ width: w, height: h }} className="block" />
    </div>
  );
}

function ImagePreview({ blob, alt, onRendered }: { blob: Blob; alt: string; onRendered: () => void }) {
  const url = useObjectUrl(blob);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className="mx-auto max-h-[70vh]" onLoad={onRendered} /> : null;
}

function WordPreview({ blob, onRendered, onError }: { blob: Blob; onRendered: () => void; onError: () => void }) {
  const box = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { renderAsync } = await import('docx-preview');
        if (cancelled || !box.current) return;
        box.current.innerHTML = '';
        await renderAsync(blob, box.current, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true });
        if (cancelled || !box.current) return;
        // fit the page to narrow screens
        const page = box.current.querySelector<HTMLElement>('section.docx');
        const avail = box.current.clientWidth - 16;
        if (page && page.offsetWidth > avail)
          (box.current.style as CSSStyleDeclaration & { zoom: string }).zoom = String(avail / page.offsetWidth);
        setReady(true);
        onRendered();
      } catch {
        if (!cancelled) onError();
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);
  return (
    <div>
      {!ready && <Preparing label="Word" />}
      <div
        ref={box}
        className="[&_.docx-wrapper]:!items-start [&_.docx-wrapper]:!bg-transparent [&_.docx-wrapper]:!p-2 [&_section.docx]:!mb-4 [&_section.docx]:shadow-sm"
      />
    </div>
  );
}

interface SheetCell {
  text: string;
  numeric: boolean;
  bold: boolean;
  span: number;
}
interface SheetData {
  name: string;
  rows: SheetCell[][];
}

/** exceljs' cell.text ignores number formats: apply decimals and thousands, in French notation. */
function formatNumber(value: number, numFmt?: string): string {
  const fmt = numFmt ?? '';
  const decimals = (fmt.split('.')[1]?.match(/0/g) ?? []).length;
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: fmt ? decimals : 10,
    useGrouping: fmt.includes(',') || !fmt,
  });
}

function ExcelPreview({ blob, onRendered, onError }: { blob: Blob; onRendered: () => void; onError: () => void }) {
  const [sheets, setSheets] = React.useState<SheetData[] | null>(null);
  const [active, setActive] = React.useState(0);
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ExcelJS = (await import('exceljs')).default;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await blob.arrayBuffer());
        const data: SheetData[] = wb.worksheets.map(ws => {
          const rows: SheetCell[][] = [];
          const cols = Math.min(ws.columnCount, 40);
          ws.eachRow({ includeEmpty: true }, (row, n) => {
            if (n > 500) return;
            const cells: SheetCell[] = [];
            for (let c = 1; c <= cols; c++) {
              const cell = row.getCell(c);
              if (cell.isMerged && cell.master !== cell) continue;
              let span = 1;
              while (c + span <= cols && row.getCell(c + span).isMerged && row.getCell(c + span).master === cell) span++;
              const v = cell.value as unknown;
              const num =
                typeof v === 'number'
                  ? v
                  : typeof v === 'object' && v !== null && 'result' in v && typeof (v as { result: unknown }).result === 'number'
                    ? ((v as { result: number }).result as number)
                    : null;
              cells.push({ text: num !== null ? formatNumber(num, cell.numFmt) : cell.text, numeric: num !== null, bold: !!cell.font?.bold, span });
            }
            rows.push(cells);
          });
          return { name: ws.name, rows };
        });
        if (cancelled) return;
        setSheets(data);
        onRendered();
      } catch {
        if (!cancelled) onError();
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  if (!sheets) return <Preparing label="Excel" />;
  const sheet = sheets[active];
  return (
    <div className="bg-card">
      <div role="tablist" aria-label="Feuilles du classeur" className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b bg-card p-1">
        {sheets.map((s, i) => (
          <button
            key={s.name}
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={cn('whitespace-nowrap rounded px-3 py-2 text-sm', i === active ? 'bg-info-subtle font-medium text-info-text' : 'hover:bg-muted')}
          >
            {s.name}
          </button>
        ))}
        <span className="ml-auto self-center whitespace-nowrap px-2 text-xs text-muted-foreground">
          {sheets.length} feuille{sheets.length > 1 ? 's' : ''}
        </span>
      </div>
      {sheet && (
        <table className="w-max min-w-full border-collapse text-sm">
          <caption className="sr-only">{sheet.name}</caption>
          <tbody>
            {sheet.rows.map((r, i) => (
              <tr key={i} className="border-b">
                <th scope="row" className="w-10 bg-muted px-2 text-right text-xs font-normal text-muted-foreground">
                  {i + 1}
                </th>
                {r.map((c, j) => (
                  <td
                    key={j}
                    colSpan={c.span > 1 ? c.span : undefined}
                    className={cn('whitespace-nowrap border-l px-2 py-1', c.numeric && 'text-right tabular-nums', c.bold && 'font-semibold')}
                  >
                    {c.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
