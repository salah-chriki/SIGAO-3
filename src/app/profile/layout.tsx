import { Header } from '@/components/layout/header';

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center p-4 md:p-6 lg:p-8">
        <div className="w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
