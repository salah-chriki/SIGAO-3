'use client';

import * as React from 'react';
import { useDocumentTitle } from '@/hooks/use-document-title';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { routeIcon } from '@/lib/route-icons';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface Breadcrumb {
  label: string;
  /** Omit on the current page (the last crumb). */
  href?: string;
  /** Defaults to the destination's icon (lib/route-icons); pass one for the current page. */
  icon?: LucideIcon;
}

export interface PageHeaderProps {
  title: React.ReactNode;
  /**
   * The browser tab's name (« Appels d’offres · SIGAO »). Defaults to `title` when it is plain text; pass it when
   * the title is an element, or `null` to leave the tab's name alone.
   */
  documentTitle?: string | null;
  description?: React.ReactNode;
  breadcrumbs?: Breadcrumb[];
  /** Back button left of the title: a link (href) or an action (onClick, e.g. router.back). */
  back?: { href?: string; onClick?: () => void; label?: string };
  /** Primary page actions, right-aligned on wide screens, wrapping under the title on phones. */
  actions?: React.ReactNode;
  /** Small elements next to the title on its first line (reference badge…). */
  titleAddon?: React.ReactNode;
  /** Extra content under the title, e.g. a stage tracker or a "next action" line. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * The top of every page: breadcrumbs, one `<h1>`, a short description and the page's main actions.
 * One h1 per page gives screen-reader users a reliable landmark (WCAG 1.3.1, 2.4.6).
 *
 * Title: 24 px on phones, 30 px from md, semibold. Long titles (DAO and project names) are clamped to 3 lines with
 * the full text in `title`; the back button stays aligned with the first line.
 */
export function PageHeader({
  title,
  documentTitle,
  description,
  breadcrumbs,
  back,
  actions,
  titleAddon,
  children,
  className,
}: PageHeaderProps) {
  const backLabel = back?.label ?? 'Retour';
  // Every tab used to be named « SIGAO »: with several dossiers open, or in the history, they couldn't be told apart
  useDocumentTitle(documentTitle === undefined ? (typeof title === 'string' ? title : null) : documentTitle);
  return (
    <div className={cn('min-w-0 space-y-2', className)}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Fil d’Ariane">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              const icon = crumb.icon ?? (crumb.href ? routeIcon(crumb.href) : undefined);
              const iconElement =
                icon && React.createElement(icon, { className: 'size-4 shrink-0', 'aria-hidden': true });
              return (
                <li key={`${crumb.label}-${index}`} className="flex min-w-0 max-w-full items-center gap-1">
                  {crumb.href && !isLast ? (
                    <Link
                      href={crumb.href}
                      className="inline-flex items-center gap-1 rounded-sm underline-offset-4 hover:text-foreground hover:underline"
                    >
                      {iconElement}
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={cn('inline-flex min-w-0 items-center gap-1', isLast && 'font-medium text-foreground')}
                    >
                      {iconElement}
                      {/* one line: the h1 under it has the whole name */}
                      <span aria-current={isLast ? 'page' : undefined} className="line-clamp-1 break-all">
                        {crumb.label}
                      </span>
                    </span>
                  )}
                  {!isLast && <ChevronRight className="size-4" aria-hidden="true" />}
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      {/* The actions sit on the title's line while the title keeps a readable width (md:min-w-80); wider ones wrap
          under it instead of squeezing it to nothing. */}
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-start md:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3 max-md:flex-none md:min-w-80 md:gap-4">
          {back &&
            (back.href ? (
              <Button asChild variant="outline" size="icon" className="mt-0 shrink-0 md:mt-px">
                <Link href={back.href} aria-label={backLabel}>
                  <ArrowLeft aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="icon" className="shrink-0" onClick={back.onClick} aria-label={backLabel}>
                <ArrowLeft aria-hidden="true" />
              </Button>
            ))}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1
                className="min-w-0 break-words text-2xl font-semibold tracking-tight line-clamp-3 md:text-3xl"
                title={typeof title === 'string' ? title : undefined}
              >
                {title}
              </h1>
              {titleAddon}
            </div>
            {description && <p className="text-base text-muted-foreground">{description}</p>}
          </div>
        </div>
        {/* phones: buttons that share the row grow to the same edges */}
        {actions && (
          <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 max-sm:[&>*]:grow">{actions}</div>
        )}
      </div>
      {children}
    </div>
  );
}
