'use client';

import Link, { type LinkProps } from 'next/link';
import { useLoadingStore } from '@/stores/loading-store';
import type { AnchorHTMLAttributes, MouseEvent, PropsWithChildren } from 'react';

// Accepts normal anchor attributes too (aria-current, title, aria-label…)
type TransitionLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> &
  LinkProps &
  PropsWithChildren<{ className?: string }>;

/** The URL a link leads to, as "/path?query" (the hash is ignored: it never loads a page) */
function targetOf(href: LinkProps['href']): string | null {
  if (typeof window === 'undefined') return null;
  const raw =
    typeof href === 'string'
      ? href
      : `${href.pathname ?? window.location.pathname}${
          href.query ? `?${new URLSearchParams(href.query as Record<string, string>).toString()}` : (href.search ?? '')
        }`;
  try {
    const url = new URL(raw, window.location.href);
    if (url.origin !== window.location.origin) return null;
    return url.pathname + url.search;
  } catch {
    return null;
  }
}

export function TransitionLink({ children, href, className, onClick, target, ...props }: TransitionLinkProps) {
  const { startLoading } = useLoadingStore();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    // Opened elsewhere (new tab / window, download) or cancelled: this page doesn't change, so no bar
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      (target && target !== '_self')
    ) {
      return;
    }
    // Compared with the full current URL, query included: "/daos" ↔ "/daos?vue=etapes" is a navigation too, and a
    // link to the page already shown is not one
    const next = targetOf(href);
    if (next && next !== window.location.pathname + window.location.search) {
      startLoading();
    }
  };

  return (
    <Link href={href} onClick={handleClick} className={className} target={target} {...props}>
      {children}
    </Link>
  );
}
