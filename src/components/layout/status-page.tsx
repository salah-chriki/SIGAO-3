import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * A whole-page message outside the app's pages: page not found, access refused, unexpected error. One layout for
 * the three, so each says what happened, why, and gives a way out.
 */
export function StatusPage({
  icon: Icon,
  tone = 'neutral',
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  tone?: 'neutral' | 'danger';
  title: string;
  description: ReactNode;
  /** The ways out: buttons or links, stacked. */
  children: ReactNode;
}) {
  return (
    <main id="main-content" className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div
            className={cn(
              'mx-auto w-fit rounded-full p-3',
              tone === 'danger' ? 'bg-destructive-subtle text-destructive' : 'bg-muted text-muted-foreground'
            )}
          >
            <Icon className="size-10" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
          <CardDescription className="text-base">{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">{children}</CardContent>
      </Card>
    </main>
  );
}
