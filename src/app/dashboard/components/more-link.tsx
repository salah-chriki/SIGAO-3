'use client';

import { ArrowRight, type LucideIcon } from 'lucide-react';
import { TransitionLink } from '@/components/shared/transition-link';

/**
 * A pointer under the inbox to the role's wider view, which has its own page (SM: the board in "Appels d'offres";
 * Admin and Consultant: the overview in "Rapports"), so the home page stays the to-do list.
 */
export function MoreLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <TransitionLink
      href={href}
      className="group flex items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:border-primary-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
    >
      <Icon className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      <ArrowRight
        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1"
        aria-hidden="true"
      />
    </TransitionLink>
  );
}
