import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { StoreProvider } from '@/components/shared/store-provider';
import { PageTransitionManager } from '@/components/layout/page-transition-manager';
import AuthErrorHandler from '@/components/auth/auth-error-handler';
import { PermissionErrorHandler } from '@/components/shared/PermissionErrorHandler';
import { cn } from '@/lib/utils';
import { getApiHost } from '@/lib/api-config';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};
export const metadata: Metadata = {
  title: 'SIGAO',
  description: "Système informatique de gestion des appels d’offres",
  keywords: "Tenders Manager, appels d’offres, gestion, tenders, procurement",
  authors: [{ name: 'ONSSA' }],
  robots: 'noindex, nofollow', // Since this is internal
};

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Reading the request makes every page render per request, with the nonce of its Content-Security-Policy
  // (src/middleware.ts): a page prerendered at build time would carry no nonce and its scripts would be blocked
  await headers();
  const apiHost = getApiHost();

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Preload critical resources */}
        <link rel="preconnect" href={apiHost} />
        <link rel="dns-prefetch" href={apiHost} />
        {/* Optimize rendering */}
        <meta name="color-scheme" content="light" />
        {/* design-token-ignore: a meta tag needs a literal colour (browser chrome), same as --background */}
        <meta name="theme-color" content="#fcfdff" />
      </head>
      <body className={cn('font-body antialiased', inter.variable, jetbrainsMono.variable)} suppressHydrationWarning>
        <StoreProvider>
          <AuthErrorHandler>
            <PermissionErrorHandler
              showAsToast={true}
              maxErrors={3}
              autoDismissTimeout={8000}
              className="fixed top-4 right-4 z-50 max-w-md"
            />
            <PageTransitionManager>{children}</PageTransitionManager>
          </AuthErrorHandler>
        </StoreProvider>
        <Toaster />
      </body>
    </html>
  );
}
