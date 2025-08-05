import type { Metadata, Viewport } from 'next';
import { PT_Sans, Playfair_Display } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { StoreProvider } from '@/components/shared/store-provider';
import { PageTransitionManager } from '@/components/layout/page-transition-manager';
import { cn } from '@/lib/utils';
import { getApiHost } from '@/lib/api-config';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};
export const metadata: Metadata = {
  title: "Tenders Manager - SIGAO",
  description: "Système Informatique de Gestion d'Appels d'Offres",
  keywords: "Tenders Manager, appels d'offres, gestion, tenders, procurement",
  authors: [{ name: "Tenders Manager" }],
  viewport: "width=device-width, initial-scale=1, maximum-scale=5",
  robots: "noindex, nofollow", // Since this is internal
};

const ptSans = PT_Sans({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-pt-sans',
  display: 'swap',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-playfair-display',
  display: 'swap',
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const apiHost = getApiHost();

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Preload critical resources */}
        <link rel="preconnect" href={apiHost} />
        <link rel="dns-prefetch" href={apiHost} />
        {/* Optimize rendering */}
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#476A91" />
      </head>
      <body className={cn("font-body antialiased", ptSans.variable, playfairDisplay.variable)} suppressHydrationWarning>
        <StoreProvider>
          <PageTransitionManager>
            {children}
          </PageTransitionManager>
        </StoreProvider>
        <Toaster />
      </body>
    </html>
  );
}
