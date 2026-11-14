import Image from 'next/image';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';

// One frame for every screen outside the app: sign-in, forgotten / reset / change password, sign-out, expired
// session, and their loading skeletons. The screens used to draw it each their own way (logo inside or outside the
// card, gradient or plain background, shadow-sm or shadow-lg, icon 40 or 48 px), so moving from one to the next, or
// from a skeleton to its page, shifted everything. No hooks here: the route skeletons render it on the server.

/** The ONSSA logo is 762 × 409: drawn at its own ratio (a square box left 70 px of blank space under it) */
const LOGO = { width: 152, height: 82 };

export function AuthBrand({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 text-center', className)}>
      <Image
        src="/images/onssa.png"
        alt="ONSSA – Office national de sécurité sanitaire des produits alimentaires"
        width={LOGO.width}
        height={LOGO.height}
        className="h-auto w-28 object-contain sm:w-36"
        priority
      />
      <p className="text-sm font-medium text-muted-foreground">
        <span className="font-semibold text-foreground">SIGAO</span>
        <span aria-hidden="true"> · </span>
        Gestion des appels d’offres
      </p>
    </div>
  );
}

interface AuthShellProps {
  children: ReactNode;
  /** Off for a skeleton or splash inside a region that already has the landmark */
  landmark?: boolean;
  className?: string;
}

/** The centred column: brand, the card, and the notice under it. Scrolls on short screens instead of clipping. */
export function AuthShell({ children, landmark = true, className }: AuthShellProps) {
  const Root = landmark ? 'main' : 'div';
  return (
    <Root
      id={landmark ? 'main-content' : undefined}
      className={cn(
        'flex min-h-dvh w-full flex-col items-center justify-center bg-muted-subtle px-4 py-8 sm:py-12',
        className
      )}
    >
      <div className="flex w-full max-w-md flex-col gap-6">
        <AuthBrand />
        {children}
        <p className="text-balance text-center text-xs text-muted-foreground">
          Accès réservé aux agents habilités de l’ONSSA. Les connexions et les actions sont journalisées.
        </p>
      </div>
    </Root>
  );
}

interface AuthCardProps {
  /** The screen's icon; none on the sign-in card, where the brand above says it all */
  icon?: LucideIcon;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Secondary ways out, under a rule */
  footer?: ReactNode;
  className?: string;
}

const TONES = {
  primary: 'bg-primary-subtle text-primary',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning-text',
  danger: 'bg-destructive-subtle text-destructive',
} as const;

/** The card of an auth screen: icon, the page's h1 and what to do, the form, then the way back */
export function AuthCard({ icon: Icon, tone = 'primary', title, description, children, footer, className }: AuthCardProps) {
  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="items-center gap-2 text-center">
        {Icon && (
          <div className={cn('flex size-12 items-center justify-center rounded-full', TONES[tone])}>
            <Icon className="size-6" aria-hidden="true" />
          </div>
        )}
        <h1 className="text-balance text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <CardDescription className="text-pretty">{description}</CardDescription>}
      </CardHeader>
      {children && <CardContent>{children}</CardContent>}
      {footer && <CardFooter className="flex-col items-stretch gap-2 border-t pt-4 sm:pt-6">{footer}</CardFooter>}
    </Card>
  );
}

