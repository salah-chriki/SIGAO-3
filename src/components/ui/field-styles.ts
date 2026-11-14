/**
 * One look for every form control (Input, Textarea, Select trigger), in every state:
 * - default: white surface, 1 px field border (3.4:1, WCAG 1.4.11), 16 px text on phones (no iOS zoom) and 14 px from sm
 * - hover: darker border
 * - focus-visible: 2 px ring + offset (keyboard only; a mouse click does not draw the ring)
 * - disabled: grey surface, value still readable (not faded), not-allowed cursor
 * - read-only: grey surface, normal text — for values filled in by the app (Direction, Division). Keyed on the
 *   `readonly` attribute, not on CSS :read-only: that pseudo-class matches every element the user can't type in,
 *   buttons included, so every Select trigger and date button used to look read-only.
 * - error: built in through aria-invalid (red border + ring), so a field is never invalid without showing it
 */
export const fieldBase = [
  'w-full rounded-md border border-input bg-card px-3 text-base text-foreground sm:text-sm',
  'transition-colors placeholder:text-muted-foreground hover:border-muted-foreground',
  'ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:hover:border-input',
  '[&[readonly]]:bg-muted [&[readonly]]:hover:border-input',
  'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-destructive',
].join(' ');

/**
 * Native checkbox / radio, same size, colour and focus ring everywhere (the forms had 14 px and 16 px boxes and
 * focus classes that do nothing on a native control).
 */
export const checkboxBase =
  'size-4 shrink-0 cursor-pointer rounded-sm border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed';
