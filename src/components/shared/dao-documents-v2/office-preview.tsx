'use client';

import * as React from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  PreviewError,
  Preparing,
  ZoomControls,
  scrollerOf,
  toPreviewError,
  useDragPan,
  useHorizontalAnchor,
  useViewportWidth,
  useZoomKeys,
} from './preview-shared';

// ---------------------------------------------------------------------------------------------------------------
// Word
// ---------------------------------------------------------------------------------------------------------------

/** Link targets a reviewer may follow out of a document; anything else (javascript:, data:, file:…) is dropped. */
const SAFE_LINK = /^(https?:|mailto:)/i;
/** What the rendered document may load by itself: its own embedded pictures and fonts, nothing from the network. */
const LOCAL_RESOURCE = /^(blob:|data:image\/|#)/i;
/** `url(…)` in CSS that points anywhere but an embedded resource */
const REMOTE_CSS_URL = /url\(\s*['"]?(?!blob:|data:|#)[^)]*\)/gi;

/**
 * docx-preview builds the page from the file's content: a crafted .docx can carry `javascript:` link targets and
 * HTML "altChunks" (which docx-preview puts in a same-origin srcdoc iframe, where scripts would run with the
 * reviewer's session). altChunks are switched off at render; this removes whatever could still act.
 */
export function sanitizeRenderedDocument(root: ParentNode) {
  root
    .querySelectorAll(
      'script, iframe, frame, frameset, object, embed, applet, form, base, meta, link[rel]:not([rel="stylesheet"])'
    )
    .forEach(el => el.remove());
  root.querySelectorAll('*').forEach(el => {
    const tag = el.localName.toLowerCase();
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      else if (
        (name === 'href' || name === 'xlink:href' || name === 'src' || name === 'action' || name === 'formaction') &&
        /^\s*(javascript|vbscript|data:text\/html)/i.test(value)
      )
        el.removeAttribute(attr.name);
      // a picture "linked" rather than embedded in the .docx loads from its author's server when shown: the
      // request would tell them who opened the file, when, and from where. Embedded pictures are blob:/data:.
      else if (
        (name === 'src' || name === 'srcset' || ((name === 'href' || name === 'xlink:href') && tag !== 'a')) &&
        !LOCAL_RESOURCE.test(value)
      )
        el.removeAttribute(attr.name);
      else if (name === 'style' && REMOTE_CSS_URL.test(value))
        el.setAttribute('style', value.replace(REMOTE_CSS_URL, 'none'));
      REMOTE_CSS_URL.lastIndex = 0;
    }
  });
  root.querySelectorAll('style').forEach(style => {
    const css = style.textContent ?? '';
    const safe = css.replace(/@import[^;]*;?/gi, '').replace(REMOTE_CSS_URL, 'none');
    if (safe !== css) style.textContent = safe;
  });
  // docx-preview writes the run's language even when the file has none ("null"), and gives pictures no text
  root.querySelectorAll('[lang]').forEach(el => {
    const lang = el.getAttribute('lang') ?? '';
    if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang)) el.removeAttribute('lang');
  });
  root.querySelectorAll('img:not([alt])').forEach(img => img.setAttribute('alt', ''));
  root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
    const href = a.getAttribute('href') ?? '';
    if (href.startsWith('#')) return; // a bookmark inside the document: handled on click
    if (SAFE_LINK.test(href)) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = a.title || `${href} (nouvel onglet)`;
    } else a.removeAttribute('href');
  });
}

const WORD_CSS = `
:host { display: block; }
.docx-wrapper { background: transparent !important; padding: 8px !important; }
.docx-wrapper > section.docx { margin-bottom: 16px !important; box-shadow: 0 1px 3px rgb(0 0 0 / 0.18); } /* design-token-ignore: page shadow on document paper, inside the shadow root */
a[href] { color: #0b57d0; text-decoration: underline; } /* design-token-ignore: Word's link colour on white paper */
`;

export function WordPreview({
  blob,
  onRendered,
  onError,
}: {
  blob: Blob;
  onRendered: () => void;
  onError: (e: PreviewError) => void;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const host = React.useRef<HTMLDivElement>(null);
  const body = React.useRef<HTMLDivElement | null>(null);
  const shadowRef = React.useRef<ShadowRoot | null>(null);
  const [natural, setNatural] = React.useState(0);
  const [zoom, setZoom] = React.useState<number | null>(null);
  const { viewport: avail } = useViewportWidth(root);
  const fit = natural > 0 && avail > 0 ? Math.min(1, avail / natural) : 1;
  const effective = zoom ?? fit;

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const el = host.current;
        if (!el) return;
        const shadow = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
        shadowRef.current = shadow;
        shadow.replaceChildren();
        const style = document.createElement('style');
        style.textContent = WORD_CSS;
        const styles = document.createElement('div');
        const content = document.createElement('div');
        shadow.append(style, styles, content);
        body.current = content;
        // bookmarks ("#_Toc…") scroll inside the preview instead of changing the page's address
        shadow.addEventListener('click', e => {
          const a = (e.target as Element)?.closest?.('a[href^="#"]');
          if (!a) return;
          e.preventDefault();
          const id = decodeURIComponent(a.getAttribute('href')!.slice(1));
          (shadow.getElementById(id) ?? shadow.querySelector(`[name="${CSS.escape(id)}"]`))?.scrollIntoView({
            block: 'start',
          });
        });

        const { renderAsync } = await import('docx-preview');
        if (cancelled) return;
        await renderAsync(blob, content, styles, {
          inWrapper: true,
          ignoreLastRenderedPageBreak: true,
          renderAltChunks: false,
          useBase64URL: false,
          experimental: false,
        });
        if (cancelled) return;
        sanitizeRenderedDocument(shadow);
        const page = content.querySelector<HTMLElement>('section.docx');
        if (!page) throw new PreviewError('damaged', 'no page rendered');
        setNatural(page.offsetWidth + 16);
        onRendered();
      } catch (e) {
        if (!cancelled) onError(toPreviewError(e, 'damaged'));
      }
    })();
    return () => {
      cancelled = true;
      // docx-preview hands pictures and fonts over as blob: URLs and never frees them: a long annex full of scans
      // would stay in memory after the dialog closed
      const shadow = shadowRef.current;
      if (shadow) {
        const urls = new Set(shadow.innerHTML.match(/blob:[^"')\s]+/g) ?? []);
        shadow
          .querySelectorAll('style')
          .forEach(st => (st.textContent?.match(/blob:[^"')\s]+/g) ?? []).forEach(u => urls.add(u)));
        urls.forEach(u => URL.revokeObjectURL(u));
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  // a layout effect, so the scroll position below is kept against the new size, before the reader sees it
  React.useLayoutEffect(() => {
    if (body.current) (body.current.style as CSSStyleDeclaration & { zoom: string }).zoom = String(effective);
  }, [effective, natural]);

  const scrollerRef = React.useMemo(
    () => ({
      get current() {
        return scrollerOf(root.current);
      },
    }),
    []
  );
  useHorizontalAnchor(scrollerRef, effective);
  useZoomKeys(scrollerRef, effective, setZoom, natural > 0);

  return (
    // as wide as the page: the dialog's reading area is the only scroller (see PdfPreview)
    <div className="flex min-h-full w-max min-w-full flex-col">
      <div
        className="sticky left-0 top-0 z-10 flex items-center gap-2 border-b bg-card px-2 py-1 text-xs text-muted-foreground"
        style={avail ? { width: avail } : undefined}
      >
        <span className="px-1">Word</span>
        <span className="hidden sm:inline">· mise en page approchée : la version imprimée peut différer</span>
        <div className="ml-auto">
          <ZoomControls zoom={zoom} effective={effective} onZoom={setZoom} disabled={natural === 0} />
        </div>
      </div>
      <div ref={root} className="flex-1">
        {natural === 0 && <Preparing label="Word" />}
        <div ref={host} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------------------------------------------------

interface SheetCell {
  text: string;
  numeric: boolean;
  bold: boolean;
  colSpan: number;
  rowSpan: number;
}
interface SheetData {
  name: string;
  hidden: boolean;
  /** each row's number in the sheet, then its cells */
  rows: { n: number; hidden: boolean; cells: SheetCell[] }[];
  cols: number;
  hiddenCols: Set<number>;
  totalRows: number;
  totalCols: number;
}

/** Beyond this the preview says it is partial and points to the download: a reviewer must never miss data. */
const MAX_ROWS = 1000;
const MAX_COLS = 52;

export function columnName(n: number): string {
  let s = '';
  for (let c = n; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
  return s;
}

/**
 * exceljs' cell.text ignores number formats: apply decimals, thousands, percentages and literal currency text
 * ("DH", "MAD"), in French notation. Only the first (positive) section of the format is read.
 */
export function formatNumber(value: number, numFmt?: string): string {
  const raw = (numFmt ?? '').split(';')[0];
  if (!raw || /^general$/i.test(raw) || raw === '@')
    return value.toLocaleString('fr-FR', { maximumFractionDigits: 10, useGrouping: false });
  const literal = (raw.match(/"([^"]*)"/g) ?? [])
    .map(q => q.slice(1, -1))
    .join('')
    .trim();
  const currency = raw.match(/\[\$([^\]-]+)/)?.[1]?.trim() ?? '';
  const pattern = raw
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '');
  const percent = pattern.includes('%');
  const frac = pattern.split('.')[1] ?? '';
  const min = (frac.match(/0/g) ?? []).length;
  const max = min + (frac.match(/#/g) ?? []).length;
  const text = (percent ? value * 100 : value).toLocaleString('fr-FR', {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
    useGrouping: pattern.includes(','),
  });
  const unit = [currency, literal].filter(Boolean).join(' ');
  return `${text}${percent ? ' %' : ''}${unit ? ` ${unit}` : ''}`;
}

function formatDateCell(d: Date): string {
  // exceljs gives dates as UTC midnight (+ the time of day, if any)
  const hasTime = d.getUTCHours() + d.getUTCMinutes() + d.getUTCSeconds() > 0;
  return d.toLocaleString('fr-FR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

type ExcelWorksheet = import('exceljs').Worksheet;
type ExcelCell = import('exceljs').Cell;

function readSheet(ws: ExcelWorksheet): SheetData {
  // rowCount / columnCount include rows and columns that are only formatted (often the whole sheet, 1 048 576
  // rows): count up to the last cell that holds something
  let totalRows = 0;
  let totalCols = 0;
  ws.eachRow(row => {
    let last = 0;
    row.eachCell((cell, c) => {
      if (cell.value !== null && cell.value !== undefined && cell.value !== '') last = c;
    });
    if (last > 0) {
      totalRows = row.number;
      totalCols = Math.max(totalCols, last);
    }
  });
  const cols = Math.min(totalCols, MAX_COLS);
  const lastRow = Math.min(totalRows, MAX_ROWS);
  const hiddenCols = new Set<number>();
  for (let c = 1; c <= cols; c++) if (ws.getColumn(c).hidden) hiddenCols.add(c);

  const rows: SheetData['rows'] = [];
  for (let r = 1; r <= lastRow; r++) {
    const row = ws.getRow(r);
    const cells: SheetCell[] = [];
    for (let c = 1; c <= cols; c++) {
      const cell = row.getCell(c);
      // a cell covered by a merge is drawn by its master's row/col span
      if (cell.isMerged && cell.master !== cell) {
        cells.push({ text: '', numeric: false, bold: false, colSpan: 0, rowSpan: 0 });
        continue;
      }
      let colSpan = 1;
      let rowSpan = 1;
      if (cell.isMerged) {
        while (c + colSpan <= cols && row.getCell(c + colSpan).master === cell) colSpan++;
        while (r + rowSpan <= lastRow && ws.getRow(r + rowSpan).getCell(c).master === cell) rowSpan++;
      }
      cells.push({ ...cellText(cell), bold: !!cell.font?.bold, colSpan, rowSpan });
    }
    rows.push({ n: r, hidden: !!row.hidden, cells });
  }
  return { name: ws.name, hidden: ws.state !== 'visible' && !!ws.state, rows, cols, hiddenCols, totalRows, totalCols };
}

function cellText(cell: ExcelCell): { text: string; numeric: boolean } {
  const v = cell.value as unknown;
  const result = typeof v === 'object' && v !== null && 'result' in v ? (v as { result: unknown }).result : v;
  if (typeof result === 'number') return { text: formatNumber(result, cell.numFmt), numeric: true };
  if (result instanceof Date) return { text: formatDateCell(result), numeric: true };
  try {
    return { text: cell.text ?? '', numeric: false };
  } catch {
    return { text: '', numeric: false };
  }
}

export function ExcelPreview({
  blob,
  onRendered,
  onError,
}: {
  blob: Blob;
  onRendered: () => void;
  onError: (e: PreviewError) => void;
}) {
  const [sheets, setSheets] = React.useState<SheetData[] | null>(null);
  const [active, setActive] = React.useState(0);
  const reported = React.useRef(false);
  const panel = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ExcelJS = (await import('exceljs')).default;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await blob.arrayBuffer());
        const data = wb.worksheets.map(readSheet);
        if (cancelled) return;
        if (data.length === 0) throw new PreviewError('damaged', 'no worksheet');
        setSheets(data);
        // open on the first sheet Excel would show
        setActive(
          Math.max(
            0,
            data.findIndex(s => !s.hidden)
          )
        );
      } catch (e) {
        if (!cancelled) onError(toPreviewError(e, 'damaged'));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  // the read counts once the table is in the page, not when the file is parsed
  React.useEffect(() => {
    if (!sheets || reported.current) return;
    reported.current = true;
    // the dialog put the keyboard on its reading area, which doesn't scroll for a spreadsheet: hand it to the grid
    // so the arrows and Page Down move through the rows straight away
    const outer = panel.current?.closest<HTMLElement>('[data-preview-scroller]');
    if (outer && document.activeElement === outer) panel.current?.focus({ preventScroll: true });
    onRendered();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets]);

  const columns = useColumnScroll(panel, `${active}:${sheets ? 1 : 0}`);

  if (!sheets) return <Preparing label="Excel" />;
  const sheet = sheets[active] ?? sheets[0];
  const truncated = sheet.totalRows > MAX_ROWS || sheet.totalCols > MAX_COLS;
  const hiddenParts = sheet.hidden || sheet.hiddenCols.size > 0 || sheet.rows.some(r => r.hidden);
  const tabId = (i: number) => `xl-tab-${i}`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex shrink-0 items-center gap-1 border-b bg-card">
        <div
          role="tablist"
          aria-label="Feuilles du classeur"
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto p-1"
          onKeyDown={e => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            const next = (active + (e.key === 'ArrowRight' ? 1 : sheets.length - 1)) % sheets.length;
            setActive(next);
            document.getElementById(tabId(next))?.focus();
          }}
        >
          {sheets.map((s, i) => (
            <button
              key={`${i}-${s.name}`}
              id={tabId(i)}
              role="tab"
              aria-selected={i === active}
              aria-controls="xl-panel"
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={cn(
                'whitespace-nowrap rounded-md px-3 py-2 text-sm',
                i === active ? 'bg-info-subtle font-medium text-info-text' : 'hover:bg-muted',
                s.hidden && 'italic'
              )}
            >
              {s.name}
              {s.hidden && <span className="text-muted-foreground"> (masquée)</span>}
            </button>
          ))}
          <span className="ml-auto self-center whitespace-nowrap px-2 text-xs text-muted-foreground">
            {sheets.length} feuille{sheets.length > 1 ? 's' : ''}
          </span>
        </div>
        {/* A wide sheet says so, says where the reader is, and lets a plain mouse move across it: the wheel only
            scrolls down, and Shift + wheel or the thin scrollbar at the bottom are easy to miss. */}
        {columns.overflows && (
          <div
            role="group"
            aria-label="Colonnes"
            className="flex shrink-0 items-center gap-0.5 border-l px-1 text-xs text-muted-foreground"
          >
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={() => columns.page(-1)}
              disabled={!columns.canLeft}
              aria-label="Colonnes précédentes"
              title="Colonnes précédentes (←, ou Maj + molette)"
              aria-controls="xl-panel"
            >
              <ChevronLeft />
            </Button>
            <span className="min-w-[4.5rem] whitespace-nowrap text-center tabular-nums" aria-live="polite">
              <span className="sr-only">Colonnes affichées : </span>
              {columns.first === columns.last
                ? columnName(columns.first)
                : `${columnName(columns.first)}–${columnName(columns.last)}`}{' '}
              sur {columnName(sheet.cols)}
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={() => columns.page(1)}
              disabled={!columns.canRight}
              aria-label="Colonnes suivantes"
              title="Colonnes suivantes (→, ou Maj + molette)"
              aria-controls="xl-panel"
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      {(truncated || hiddenParts) && (
        <div className="shrink-0 space-y-1 border-b bg-warning-subtle px-3 py-2 text-xs text-warning-text">
          {truncated && (
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                Aperçu partiel : {Math.min(sheet.totalRows, MAX_ROWS)} lignes sur {sheet.totalRows} et{' '}
                {Math.min(sheet.totalCols, MAX_COLS)} colonnes sur {sheet.totalCols}. Téléchargez le fichier pour tout
                voir.
              </span>
            </p>
          )}
          {hiddenParts && (
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                {sheet.hidden
                  ? 'Cette feuille est masquée dans Excel.'
                  : 'Cette feuille a des lignes ou colonnes masquées dans Excel.'}{' '}
                Elles sont affichées ici (en italique), pour que rien n’échappe à la lecture.
              </span>
            </p>
          )}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* shadows at the cut edges: there are more columns that way */}
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-0 z-30 w-4 bg-gradient-to-r from-foreground/15 to-transparent transition-opacity', // design-token-ignore: a see-through edge shadow needs alpha
            columns.canLeft ? 'opacity-100' : 'opacity-0'
          )}
          // beside the scrollbars, never over them
          style={{ left: columns.stickyWidth, bottom: columns.barBottom }}
        />
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-0 z-30 w-4 bg-gradient-to-l from-foreground/15 to-transparent transition-opacity', // design-token-ignore: a see-through edge shadow needs alpha
            columns.canRight ? 'opacity-100' : 'opacity-0'
          )}
          style={{ right: columns.barRight, bottom: columns.barBottom }}
        />
        <div
          ref={panel}
          id="xl-panel"
          role="tabpanel"
          aria-labelledby={tabId(active)}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {sheet.rows.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">Feuille vide.</p>
          ) : (
            <table className="w-max min-w-full border-collapse text-sm">
              <caption className="sr-only">{sheet.name}</caption>
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-20 w-10 border-b border-r bg-muted" aria-hidden />
                  {Array.from({ length: sheet.cols }, (_, c) => (
                    <th
                      key={c}
                      scope="col"
                      className={cn(
                        'sticky top-0 z-10 border-b border-l bg-muted px-2 py-1 text-center text-xs font-normal text-muted-foreground',
                        sheet.hiddenCols.has(c + 1) && 'italic'
                      )}
                    >
                      {columnName(c + 1)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map(r => (
                  <tr key={r.n} className={cn('border-b', r.hidden && 'italic text-muted-foreground')}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 w-10 border-r bg-muted px-2 text-right text-xs font-normal text-muted-foreground"
                    >
                      {r.n}
                    </th>
                    {r.cells.map((c, j) =>
                      c.colSpan === 0 ? null : (
                        <td
                          key={j}
                          colSpan={c.colSpan > 1 ? c.colSpan : undefined}
                          rowSpan={c.rowSpan > 1 ? c.rowSpan : undefined}
                          className={cn(
                            'border-l px-2 py-1 align-top',
                            c.numeric
                              ? 'whitespace-nowrap text-right tabular-nums'
                              : 'max-w-md whitespace-pre-wrap break-words',
                            c.bold && 'font-semibold',
                            sheet.hiddenCols.has(j + 1) && 'italic text-muted-foreground'
                          )}
                        >
                          {c.text}
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Where a wide sheet's grid is scrolled to: which columns are in view (by their letter in the header row), whether
 * there is more on either side, and a page step that keeps one column of context. `resetKey` changes with the sheet.
 */
function scrollToStart(el: HTMLElement) {
  el.scrollLeft = 0;
}

function useColumnScroll(panel: React.RefObject<HTMLDivElement | null>, resetKey: string) {
  const [state, setState] = React.useState({
    overflows: false,
    canLeft: false,
    canRight: false,
    first: 1,
    last: 1,
    stickyWidth: 0,
    // the grid's own scrollbars (0 where they overlay the content)
    barRight: 0,
    barBottom: 0,
  });

  React.useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    scrollToStart(el);
    let frame = 0;
    const measure = () => {
      const heads = Array.from(el.querySelectorAll<HTMLElement>('thead th[scope="col"]'));
      const sticky = el.querySelector<HTMLElement>('thead th:first-child')?.offsetWidth ?? 0;
      const from = el.scrollLeft + sticky;
      const to = el.scrollLeft + el.clientWidth;
      let first = 0;
      let last = 0;
      heads.forEach((th, i) => {
        // a column counts as shown once most of it is in view
        const mid = th.offsetLeft + th.offsetWidth / 2;
        if (mid >= from && mid <= to) {
          if (!first) first = i + 1;
          last = i + 1;
        }
      });
      // a single column wider than the view: the one under its left edge
      if (!first && heads.length) {
        const i = heads.findIndex(th => th.offsetLeft + th.offsetWidth > from);
        first = last = Math.max(1, i + 1);
      }
      const max = el.scrollWidth - el.clientWidth;
      const next = {
        overflows: max > 1,
        canLeft: el.scrollLeft > 1,
        canRight: el.scrollLeft < max - 1,
        first: first || 1,
        last: last || 1,
        stickyWidth: sticky,
        barRight: Math.max(0, el.offsetWidth - el.clientWidth),
        barBottom: Math.max(0, el.offsetHeight - el.clientHeight),
      };
      setState(s => ((Object.keys(next) as (keyof typeof next)[]).every(k => s[k] === next[k]) ? s : next));
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onScroll);
    observer?.observe(el);
    const table = el.querySelector('table');
    if (table) observer?.observe(table);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [panel, resetKey]);

  const page = (dir: 1 | -1) => {
    const el = panel.current;
    if (!el) return;
    const heads = Array.from(el.querySelectorAll<HTMLElement>('thead th[scope="col"]'));
    const sticky = state.stickyWidth;
    // forward: the last column in view becomes the first; back: the first in view becomes the last
    const target =
      dir > 0
        ? (heads[state.last - 1]?.offsetLeft ?? el.scrollLeft + el.clientWidth) - sticky
        : (() => {
            const th = heads[state.first - 1];
            return th ? th.offsetLeft + th.offsetWidth - el.clientWidth : el.scrollLeft - el.clientWidth;
          })();
    // always move: a column wider than the view would otherwise leave the reader where they are
    const step = el.clientWidth - sticky;
    const left =
      dir > 0
        ? Math.max(target, el.scrollLeft + Math.min(step, 48))
        : Math.min(target, el.scrollLeft - Math.min(step, 48));
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' });
  };

  return { ...state, page };
}

// ---------------------------------------------------------------------------------------------------------------
// Image
// ---------------------------------------------------------------------------------------------------------------

export function ImagePreview({
  blob,
  alt,
  onRendered,
  onError,
}: {
  blob: Blob;
  alt: string;
  onRendered: () => void;
  onError: (e: PreviewError) => void;
}) {
  const image = React.useRef<HTMLImageElement>(null);
  const [actual, setActual] = React.useState(false);
  const [ready, setReady] = React.useState(false);
  const frame = React.useRef<HTMLDivElement>(null);
  const { viewport } = useViewportWidth(frame);
  const pan = useDragPan(actual && ready);
  // the picture's address lives as long as the blob is shown
  React.useEffect(() => {
    const u = URL.createObjectURL(blob);
    if (image.current) image.current.src = u;
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const loaded = async (img: HTMLImageElement) => {
    try {
      // decoded, so actually paintable, before it counts as seen
      if (typeof img.decode === 'function') await img.decode();
    } catch {
      /* some engines reject decode() on an already-decoded image: onLoad is enough then */
    }
    setReady(true);
    onRendered();
  };

  return (
    // at real size, as wide as the picture: the dialog's reading area is the only scroller (see PdfPreview). Fitted,
    // the picture takes its width from the area, so the frame must not take its width from the picture.
    <div ref={frame} className={cn('flex min-h-full flex-col', actual && 'w-max min-w-full')}>
      <div
        className="sticky left-0 top-0 z-10 flex items-center gap-2 border-b bg-card px-2 py-1 text-xs text-muted-foreground"
        style={actual && viewport ? { width: viewport } : undefined}
      >
        <span className="px-1">Image</span>
        {actual && ready && <span className="hidden sm:inline">· faites glisser pour vous déplacer</span>}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-8 px-2 text-xs"
          onClick={() => setActual(a => !a)}
          disabled={!ready}
          aria-pressed={actual}
        >
          {actual ? <Minimize2 /> : <Maximize2 />} {actual ? 'Ajuster à la fenêtre' : 'Taille réelle'}
        </Button>
      </div>
      {!ready && <Preparing label="image" />}
      <div
        {...pan.handlers}
        className={cn(
          'flex flex-1 p-2',
          actual ? 'items-start justify-start' : 'items-center justify-center',
          actual && ready && (pan.panning ? 'cursor-grabbing select-none' : 'cursor-grab')
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={image}
          alt={alt}
          draggable={false}
          className={cn(!ready && 'hidden', actual ? 'max-w-none' : 'max-h-[70dvh] max-w-full object-contain')}
          onLoad={e => void loaded(e.currentTarget)}
          onError={() => onError(new PreviewError('damaged', 'image could not be decoded'))}
        />
      </div>
    </div>
  );
}
