'use client';

import Link, { type LinkProps } from 'next/link';
import { useLoadingStore } from '@/stores/loading-store';
import { usePathname } from 'next/navigation';
import type { AnchorHTMLAttributes, PropsWithChildren } from 'react';

// Accepts normal anchor attributes too (aria-current, title, aria-label…)
type TransitionLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> &
  LinkProps &
  PropsWithChildren<{ className?: string }>;

export function TransitionLink({ children, href, className, ...props }: TransitionLinkProps) {
  const pathname = usePathname();
  const { startLoading } = useLoadingStore();

  const handleClick = () => {
    if (href.toString() !== pathname) {
      startLoading();
    }
  };

  return (
    <Link href={href} onClick={handleClick} className={className} {...props}>
      {children}
    </Link>
  );
}
