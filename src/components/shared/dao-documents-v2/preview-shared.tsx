'use client';

import * as React from 'react';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createAuthHeaders } from '@/lib/auth-utils';
import type { DossierDocument } from './use-dao-documents';

/** Why a preview could not be shown: each one tells the reader something different to do. */
export type PreviewErrorKind =
  | 'unauthorized' // 401: the session ended
  | 'forbidden' // 403: no access to this DAO's documents
  | 'not-found' // 404: deleted, replaced, or the file is missing on the server
  | 'network' // the connection dropped
  | 'server' // 5xx
  | 'password' // a PDF that needs a password to open
  | 'damaged' // not a valid file of its format (or one the viewer can't parse)
  | 'render'; // anything else while drawing

export class PreviewError extends Error {
  constructor(
    readonly kind: PreviewErrorKind,
    message?: string,
    readonly cause?: unknown
  ) {
    super(message ?? kind);
    this.name = 'PreviewError';
  }
}

/**
 * Why a download failed, in one sentence the reader can act on (same reasons as the preview's failure screen). Used by
 * every « Télécharger » outside the preview, which used to say only « Le téléchargement a échoué ».
 */
export function downloadFailureMessage(e: unknown, name: string): string {
  const kind = e instanceof PreviewError ? e.kind : 'network';
  switch (kind) {
    case 'unauthorized':
      return 'Votre session a expiré : reconnectez-vous, puis téléchargez à nouveau.';
    case 'forbidden':
      return `Vous n’avez pas accès à « ${name} ».`;
    case 'not-found':
      return `« ${name} » est introuvable sur le serveur : il a peut-être été retiré ou remplacé. Rechargez la page.`;
    case 'server':
      return `Le serveur n’a pas pu fournir « ${name} ». Réessayez dans un instant.`;
    case 'damaged':
      return `« ${name} » est vide ou endommagé sur le serveur. Demandez au déposant de le déposer à nouveau.`;
    default:
      return `« ${name} » n’a pas pu être téléchargé : la connexion a été interrompue. Réessayez.`;
  }
}

export const isAbort = (e: unknown) => (e as { name?: string })?.name === 'AbortError';

/** Turns whatever a viewer library threw into a reason the reader can act on. */
export function toPreviewError(e: unknown, fallback: PreviewErrorKind = 'render'): PreviewError {
  if (e instanceof PreviewError) return e;
  const name = (e as { name?: string })?.name ?? '';
  const message = String((e as { message?: string })?.message ?? '');
  if (name === 'PasswordException') return new PreviewError('password', message, e);
  if (
    name === 'InvalidPDFException' ||
    name === 'FormatError' ||
    // JSZip, under docx-preview and exceljs: the file isn't a valid .docx / .xlsx
    /central directory|zip file|is this a zip|corrupted|end of data|invalid signature/i.test(message)
  )
    return new PreviewError('damaged', message, e);
  return new PreviewError(fallback, message, e);
}

/**
 * Fetches a document's bytes. `preview` asks the API for the bytes without Content-Disposition: some browsers turn an
 * "attachment" answer to fetch() into an empty download. Failures carry the reason (session, access, missing file…).
 */
export async function fetchFile(
  doc: Pick<DossierDocument, 'id'>,
  {
    preview = false,
    signal,
    onProgress,
  }: {
    preview?: boolean;
    signal?: AbortSignal;
    /** share of the file received so far (0 to 1), when the server says how big it is */
    onProgress?: (share: number) => void;
  } = {}
): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/download${preview ? '?preview=true' : ''}`, {
      credentials: 'include',
      headers: createAuthHeaders(),
      cache: 'no-store',
      signal,
    });
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new PreviewError('network', String((e as Error)?.message ?? e), e);
  }
  if (!res.ok) {
    const kind: PreviewErrorKind =
      res.status === 401
        ? 'unauthorized'
        : res.status === 403
          ? 'forbidden'
          : res.status === 404 || res.status === 410
            ? 'not-found'
            : 'server';
    throw new PreviewError(kind, `HTTP ${res.status}`);
  }
  // a 204 (seen when some engines turn an "attachment" answer into a download) carries no file
  if (res.status === 204) throw new PreviewError('server', 'HTTP 204, no body');
  let blob: Blob;
  try {
    blob = onProgress ? await readWithProgress(res, onProgress) : await res.blob();
  } catch (e) {
    if (isAbort(e)) throw e;
    // the connection dropped mid-file: same advice as a failed request
    throw new PreviewError('network', String((e as Error)?.message ?? e), e);
  }
  // a stored file of 0 bytes: nothing any viewer could show
  if (blob.size === 0) throw new PreviewError('damaged', 'empty file');
  return blob;
}

/** Reads the body chunk by chunk to report progress: a 10 MB annex on a regional office's link takes a while. */
async function readWithProgress(res: Response, onProgress: (share: number) => void): Promise<Blob> {
  const total = Number(res.headers.get('content-length')) || 0;
  const type = res.headers.get('content-type') ?? '';
  if (!total || !res.body || typeof res.body.getReader !== 'function') return res.blob();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress(Math.min(1, received / total));
  }
  return new Blob(chunks as BlobPart[], { type });
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The wait before a document shows. With `progress` (0 to 1) it says how much of the file has arrived: a reader on a
 * slow link sees it move instead of a spinner that might be stuck.
 */
export function Preparing({ label, progress }: { label: string; progress?: number | null }) {
  const pct = progress == null ? null : Math.round(progress * 100);
  return (
    <div role="status" className="space-y-2 p-6 text-sm text-muted-foreground">
      <p className="flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        {pct === null || pct >= 100 ? `Préparation de l’aperçu ${label}…` : `Récupération du fichier… ${pct} %`}
      </p>
      {pct !== null && pct < 100 && (
        <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

/** The zoom level after `current`, one step in `dir`, or null at either end. */
export function nextZoom(current: number, dir: 1 | -1): number | null {
  const next = dir > 0 ? ZOOMS.find(z => z > current + 0.01) : [...ZOOMS].reverse().find(z => z < current - 0.01);
  return next ?? null;
}

/**
 * Zoom out / level / zoom in / fit, the same in every viewer. `zoom` null means "fit to the width"; `effective` is
 * the scale actually shown then, so stepping from "fit" goes to the next level up or down from what is on screen.
 */
export function ZoomControls({
  zoom,
  effective,
  onZoom,
  disabled,
}: {
  zoom: number | null;
  effective: number;
  onZoom: (z: number | null) => void;
  disabled?: boolean;
}) {
  const out = nextZoom(effective, -1);
  const into = nextZoom(effective, 1);
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Zoom">
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={() => out && onZoom(out)}
        disabled={disabled || !out}
        aria-label="Réduire (touche −)"
        title="Réduire (−)"
      >
        <ZoomOut />
      </Button>
      <span className="w-14 text-center text-xs tabular-nums" aria-live="polite">
        {Math.round(effective * 100)} %<span className="sr-only">{zoom === null ? ', ajusté à la largeur' : ''}</span>
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={() => into && onZoom(into)}
        disabled={disabled || !into}
        aria-label="Agrandir (touche +)"
        title="Agrandir (+)"
      >
        <ZoomIn />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-8 px-2 text-xs"
        onClick={() => onZoom(null)}
        disabled={disabled || zoom === null}
        title="Ajuster à la largeur (0)"
      >
        Ajuster
      </Button>
    </div>
  );
}

/**
 * Keyboard (+ − 0) and Ctrl/⌘ + wheel zoom on a scrolling area, so the browser's own page zoom isn't triggered
 * while reading.
 */
export function useZoomKeys(
  target: React.RefObject<HTMLElement | null>,
  effective: number,
  setZoom: (z: number | null) => void,
  enabled = true
) {
  const state = React.useRef({ effective, setZoom });
  React.useEffect(() => {
    state.current = { effective, setZoom };
  });
  React.useEffect(() => {
    const el = target.current;
    if (!el || !enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const { effective: cur, setZoom: set } = state.current;
      if (e.key === '+' || e.key === '=') {
        const z = nextZoom(cur, 1);
        if (z) set(z);
      } else if (e.key === '-' || e.key === '_') {
        const z = nextZoom(cur, -1);
        if (z) set(z);
      } else if (e.key === '0') set(null);
      else return;
      e.preventDefault();
    };
    let last = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const now = Date.now();
      if (now - last < 120) return; // one step per wheel notch, not per pixel of a trackpad pinch
      last = now;
      const { effective: cur, setZoom: set } = state.current;
      const z = nextZoom(cur, e.deltaY < 0 ? 1 : -1);
      if (z) set(z);
    };
    el.addEventListener('keydown', onKey);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('wheel', onWheel);
    };
  }, [target, enabled]);
}

/** The dialog's reading area: the one element that scrolls a document, on both axes. */
export const scrollerOf = (el: Element | null | undefined) =>
  el?.closest<HTMLElement>('[data-preview-scroller]') ?? null;

/**
 * The visible width of the reading area (`viewport`), and what's left of it inside `ref`'s horizontal padding
 * (`content`), kept up to date while the dialog is resized.
 *
 * Measured on the scroller, not on `ref`: a zoomed-in document makes its own box as wide as itself, so measuring the
 * box would make "fit to width" fit the zoomed width.
 */
export function useViewportWidth(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = React.useState({ viewport: 0, content: 0 });
  React.useLayoutEffect(() => {
    const el = ref.current;
    const scroller = scrollerOf(el) ?? el?.parentElement;
    if (!el || !scroller) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const viewport = scroller.clientWidth;
      const pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      setSize(s => {
        const next = { viewport, content: Math.max(0, Math.floor(viewport - pad)) };
        return s.viewport === next.viewport && s.content === next.content ? s : next;
      });
    };
    // measured once directly too: a background tab gets no ResizeObserver callbacks
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    // the scroller's content box also shrinks when its vertical scrollbar appears
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * Keeps the part of the document the reader was looking at horizontally in the middle of the reading area when the
 * scale changes, instead of jumping back to the left edge. Call it after any layout effect that resizes the content.
 */
function scrollLeftTo(el: HTMLElement, left: number) {
  el.scrollLeft = left;
}

export function useHorizontalAnchor(scroller: React.RefObject<HTMLElement | null>, scale: number) {
  const centre = React.useRef(0.5);
  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      centre.current = el.scrollWidth > el.clientWidth ? (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth : 0.5;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scroller]);
  React.useLayoutEffect(() => {
    const el = scroller.current;
    if (el && el.scrollWidth > el.clientWidth) scrollLeftTo(el, centre.current * el.scrollWidth - el.clientWidth / 2);
  }, [scroller, scale]);
}

/**
 * Drag with the mouse to pan the reading area, like the hand tool of a picture viewer. Mouse only: touch already pans
 * natively, and a pen may be selecting.
 */
export function useDragPan(enabled: boolean) {
  const drag = React.useRef<{ x: number; y: number; left: number; top: number; scroller: HTMLElement } | null>(null);
  const [panning, setPanning] = React.useState(false);
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!enabled || e.pointerType !== 'mouse' || e.button !== 0) return;
    const scroller = scrollerOf(e.currentTarget);
    if (!scroller) return;
    e.preventDefault(); // no native image drag, no text selection
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, scroller };
    setPanning(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    d.scroller.scrollLeft = d.left - (e.clientX - d.x);
    d.scroller.scrollTop = d.top - (e.clientY - d.y);
  };
  const end = () => {
    drag.current = null;
    setPanning(false);
  };
  return {
    panning,
    handlers: enabled ? { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end } : {},
  };
}
