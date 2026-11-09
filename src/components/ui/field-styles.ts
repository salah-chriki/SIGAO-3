/**
 * One look for every form control (Input, Textarea, Select trigger), in every state:
 * - default: white surface, 1 px field border (3.4:1, WCAG 1.4.11), 16 px text on phones (no iOS zoom) and 14 px from sm
 * - hover: darker border
 * - focus-visible: 2 px ring + offset (keyboard only; a mouse click does not draw the ring)
 * - disabled: grey surface, value still readable (not faded), not-allowed cursor
 * - read-only: grey surface, normal text — for values filled in by the app (Direction, Division)
 * - error: built in through aria-invalid (red border + ring), so a field is never invalid without showing it
 */
export const fieldBase = [
  'w-full rounded-md border border-input bg-card px-3 text-base text-foreground sm:text-sm',
  'transition-colors placeholder:text-muted-foreground hover:border-muted-foreground',
  'ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:hover:border-input',
  'read-only:bg-muted read-only:hover:border-input',
  'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-destructive',
].join(' ');
