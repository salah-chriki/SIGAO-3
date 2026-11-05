'use client';

import * as React from 'react';
import { Download, Loader2 } from 'lucide-react';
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
          {doc.updatedAt && ` le ${formatDate(doc.updatedAt)}`}
          {readRequired && shown && ' · enregistré comme lu'}
        </DialogDescription>
      </DialogHeader>
      <div
        tabIndex={0}
        role="region"
        aria-label={`Contenu de ${doc.name}`}
        className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {failed && (
          <p className="p-6 text-sm text-destructive">L’aperçu n’a pas pu être affiché. Téléchargez le fichier pour le lire.</p>
        )}
        {!failed && canPreview(kind) && !blob && <Preparing label={KIND_LABEL[kind]} />}
        {!failed && blob && kind === 'pdf' && <PdfPreview blob={blob} title={doc.name} onRendered={rendered} />}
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

function PdfPreview({ blob, title, onRendered }: { blob: Blob; title: string; onRendered: () => void }) {
  // typed so the browser's viewer opens it; memoized, or a new Blob each render would loop the effect
  const typed = React.useMemo(() => new Blob([blob], { type: 'application/pdf' }), [blob]);
  const url = useObjectUrl(typed);
  return url ? <iframe src={url} title={title} className="h-[70vh] w-full bg-white" onLoad={onRendered} /> : null;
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
        className="[&_.docx-wrapper]:!items-start [&_.docx-wrapper]:!bg-transparent [&_.docx-wrapper]:!p-2 [&_section.docx]:!mb-4 [&_section.docx]:shadow"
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
            className={cn('whitespace-nowrap rounded px-3 py-1.5 text-sm', i === active ? 'bg-info/10 font-medium text-info-text' : 'hover:bg-muted')}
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
