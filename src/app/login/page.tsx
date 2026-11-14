'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useDocumentTitle } from '@/hooks/use-document-title';
import LoginForm from '@/components/layout/login-form';
import { AuthShell } from '@/components/auth/auth-shell';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';
import { useAuthStore } from '@/stores/auth-store';
import { safeReturnPath } from '@/lib/return-path';
import { isLoginReason, LOGIN_REASONS } from '@/lib/auth-copy';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CheckCircle2, Clock, Info } from 'lucide-react';

const REASON_ICONS = { warning: Clock, success: CheckCircle2, info: Info } as const;

export default function LoginPage() {
  useDocumentTitle('Connexion');
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const searchParams = useSearchParams();
  const router = useRouter();
  const fromParam = searchParams?.get('from');
  const reasonParam = searchParams?.get('reason');

  // Whether a session was already open when the page opened (StoreProvider restores it before rendering). Only then
  // does this page send the user on. A sign-in made here also turns isAuthenticated on, before the password check
  // and the start-up data: redirecting on that sent an expired password to the dashboard and raced the form.
  const [alreadySignedIn] = useState(isAuthenticated);

  useEffect(() => {
    if (alreadySignedIn) router.replace(safeReturnPath(fromParam) ?? '/dashboard');
  }, [alreadySignedIn, fromParam, router]);

  if (alreadySignedIn) return <SplashSkeleton label="Redirection vers votre espace" />;

  const returning = !!safeReturnPath(fromParam);
  const reason = isLoginReason(reasonParam) ? LOGIN_REASONS[reasonParam] : null;
  const ReasonIcon = reason ? REASON_ICONS[reason.tone] : null;

  return (
    <AuthShell>
      {reason && ReasonIcon && (
        <Alert role="status" variant={reason.tone}>
          <ReasonIcon className="size-4" aria-hidden="true" />
          <AlertTitle>{reason.title}</AlertTitle>
          <AlertDescription>
            {reason.body}
            {returning &&
              (reasonParam === 'expired' || reasonParam === 'renew') &&
              ' Vous reviendrez ensuite sur la page où vous étiez, et votre saisie en cours a été conservée sur cet appareil.'}
          </AlertDescription>
        </Alert>
      )}
      <LoginForm from={fromParam} />
    </AuthShell>
  );
}
