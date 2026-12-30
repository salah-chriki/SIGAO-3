'use client';

/**
 * The one document-upload UI of the app: a dashed drop zone to pick or drop files, and a file row showing a file
 * (stored, queued or being sent). Taken from "Documents du DAO" v2 so every upload looks and reads the same.
 */

import * as React from 'react';
import { AlertCircle, FileText, Loader2, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BrandLogo } from '@/components/shared/brand-logo';
import { ACCEPT, KIND_LABEL, formatSize, kindOf } from '@/components/shared/dao-documents-v2/file-kinds';

export const UPLOAD_HINT = (
  <>
    <BrandLogo brand="pdf" className="align-text-bottom" />, <BrandLogo brand="word" className="align-text-bottom" /> ou{' '}
    <BrandLogo brand="excel" className="align-text-bottom" /> · 10 Mo max
  </>
);

interface FileDropZoneProps {
  /** Called with the picked or dropped files (never empty). */
  onFiles: (files: File[]) => void;
  /** Main line, e.g. "Ajouter des documents". */
  label?: React.ReactNode;
  /** Secondary line; defaults to the accepted formats and size. */
  hint?: React.ReactNode;
  multiple?: boolean;
  accept?: string;
  disabled?: boolean;
  /** Shown instead of the upload icon while the caller is busy. */
  busy?: boolean;
  className?: string;
  id?: string;
  'aria-describedby'?: string;
}

/** Dashed button that opens the file picker and accepts dropped files. */
export function FileDropZone({
  onFiles,
  label = 'Glissez-déposez ou cliquez pour ajouter des fichiers',
  hint = UPLOAD_HINT,
  multiple = true,
  accept = ACCEPT,
  disabled,
  busy,
  className,
  id,
  'aria-describedby': describedBy,
}: FileDropZoneProps) {
  const input = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const off = disabled || busy;

  const take = (list: FileList | null) => {
    if (off || !list || list.length === 0) return;
    const files = Array.from(list);
    onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={accept}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        disabled={off}
        onChange={e => {
          take(e.target.files);
          e.target.value = ''; // picking the same file again still fires
        }}
      />
      <button
        type="button"
        id={id}
        aria-describedby={describedBy}
        disabled={off}
        onClick={() => input.current?.click()}
        onDragEnter={e => {
          e.preventDefault();
          if (!off) setDragging(true);
        }}
        onDragOver={e => e.preventDefault()}
        onDragLeave={e => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          take(e.dataTransfer.files);
        }}
        className={cn(
          'flex min-h-10 w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-md border border-dashed border-input px-3 py-2 text-sm font-medium text-primary-text transition-colors',
          'hover:border-primary-border hover:bg-primary-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input disabled:hover:bg-transparent',
          dragging && 'border-primary bg-primary-subtle',
          className
        )}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
        {label}
        {hint && <span className="hidden font-normal text-muted-foreground sm:inline">· {hint}</span>}
      </button>
    </>
  );
}

interface FileRowProps {
  name: string;
  size?: number;
  mime?: string;
  /** Before the name, muted (a document's label). */
  prefix?: React.ReactNode;
  /** Extra items on the meta line, after kind and size. */
  meta?: React.ReactNode;
  /** 0–100 while sending; omit when not sending. */
  progress?: number;
  progressLabel?: string;
  error?: string | null;
  /** Lines under the meta line (notes, status). */
  children?: React.ReactNode;
  /** Buttons / selects on the right. */
  actions?: React.ReactNode;
  className?: string;
}

/** A file in a list: kind icon, name, "Kind · size · …", optional progress or error, actions on the right. */
export function FileRow({
  name,
  size,
  mime,
  prefix,
  meta,
  progress,
  progressLabel = 'Envoi…',
  error,
  children,
  actions,
  className,
}: FileRowProps) {
  const kind = kindOf(name, mime);
  const brand = kind.includes('excel') ? 'excel' : kind.includes('word') ? 'word' : kind === 'pdf' ? 'pdf' : null;
  // the logo already names the format: only what it doesn't say stays in words (« 97-2003 »)
  const kindText = brand ? KIND_LABEL[kind].replace(/^(Word|Excel|PDF) ?/, '') : KIND_LABEL[kind];
  const facts = [kindText, size !== undefined && formatSize(size)].filter(Boolean).join(' · ') || KIND_LABEL[kind];
  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-md bg-muted-subtle px-2 py-2 sm:flex-row sm:items-center sm:gap-3',
        error && 'bg-destructive-subtle',
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {brand ? (
          <BrandLogo brand={brand} className="mt-1" />
        ) : (
          <FileText className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <div className="min-w-0">
          <p className="break-words text-sm font-medium leading-5 [overflow-wrap:anywhere]">
            {prefix && <span className="text-muted-foreground">{prefix} · </span>}
            {name}
          </p>
          <p className="text-xs leading-4 text-muted-foreground">
            {facts}
            {meta}
          </p>
          {progress !== undefined && !error && (
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              <div
                className="h-1.5 w-32 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={`Envoi de ${name}`}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
              {progressLabel} {progress} %
            </div>
          )}
          {error && (
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden /> {error}
            </p>
          )}
          {children}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1 pl-6 sm:pl-0">{actions}</div>}
    </li>
  );
}

/** The list that holds FileRows. */
export function FileRowList({ className, ...props }: React.HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn('space-y-1', className)} {...props} />;
}
