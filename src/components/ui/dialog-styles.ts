/** Shared by Dialog and AlertDialog so both overlays look and move the same. */
export const dialogOverlay =
  'fixed inset-0 z-50 bg-foreground/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0';

/** Card surface, radius-lg on every screen (16 px margin on phones), overlay elevation, 24 px padding. */
export const dialogSurface =
  'fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border bg-card p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95';

export const dialogHeader = 'flex flex-col gap-2 pr-8 text-left';
export const dialogFooter = 'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end';
export const dialogTitle = 'text-lg font-semibold';
export const dialogDescription = 'text-sm text-muted-foreground';
