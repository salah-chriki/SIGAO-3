import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { StoreProvider } from '@/components/shared/store-provider';
import { getDirections, getDivisions, getUsers } from '@/lib/data';
import type { Direction, Division, User } from '@/lib/types';
import { PageTransitionManager } from '@/components/layout/page-transition-manager';
import { cn } from '@/lib/utils';
import { getApiHost } from '@/lib/api-config';

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};
export const metadata: Metadata = {
  title: "SIGAO - Système Informatique de Gestion d'Appels d'Offres",
  description: "Système Informatique de Gestion d'Appels d'Offres",
  keywords: "ONSSA, appels d'offres, gestion, tenders, procurement",
  authors: [{ name: "ONSSA" }],
  viewport: "width=device-width, initial-scale=1, maximum-scale=5",
  robots: "noindex, nofollow", // Since this is internal
};

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap', // Optimize font loading
  preload: true,
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Parallel data fetching for better performance
  const [allUsers, directions, divisions] = await Promise.all([
    getUsers(),
    getDirections(),
    getDivisions()
  ]);

  const apiHost = getApiHost();

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Preload critical resources */}
        <link rel="preconnect" href={apiHost} />
        <link rel="dns-prefetch" href={apiHost} />
        {/* Optimize rendering */}
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#1e40af" />
      </head>
      <body className={cn("font-body antialiased", inter.variable)} suppressHydrationWarning>
        <StoreProvider allUsers={allUsers} directions={directions} divisions={divisions}>
          <PageTransitionManager>
            {children}
          </PageTransitionManager>
        </StoreProvider>
        <Toaster />
      </body>
    </html>
  );
}
