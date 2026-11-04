/**
 * Records every toast the code under test raises. The app's toast store keeps only the latest few toasts
 * (TOAST_LIMIT) and lives for the whole test file, so reading toasts from the DOM both misses some and
 * picks up earlier tests' ones. Use with:
 *
 *   vi.mock('@/hooks/use-toast', async (importOriginal) =>
 *     (await import('@/test/characterization/toast-log')).recordingToastModule(await importOriginal()));
 *
 * Imports nothing from the app (see fake-backend.ts).
 */
import type { ReactNode } from 'react';

export const toastLog: string[] = [];

export function clearToasts() {
  toastLog.length = 0;
}

/** Plain text of a React node, for toasts whose description is JSX */
export function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(' ');
  if (typeof node === 'object' && 'props' in node) return nodeText((node.props as { children?: ReactNode }).children);
  return '';
}

type ToastProps = { title?: ReactNode; description?: ReactNode; variant?: string };

export function recordingToastModule<
  M extends { toast: (p: ToastProps) => unknown; useToast: () => Record<string, unknown> },
>(actual: M): M {
  const toast = (props: ToastProps) => {
    const text = [nodeText(props.title), nodeText(props.description)]
      .filter(Boolean)
      .join(' — ')
      .replace(/\s+/g, ' ')
      .trim();
    toastLog.push(props.variant ? `[${props.variant}] ${text}` : text);
    return actual.toast(props);
  };
  return { ...actual, toast, useToast: () => ({ ...actual.useToast(), toast }) };
}
