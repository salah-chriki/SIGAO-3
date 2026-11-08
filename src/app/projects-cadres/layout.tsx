import { Header } from '@/components/layout/header';
import { APP_MAIN_FRAME } from '@/lib/page-frames';

export default function ProjectsCadresLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main id="main-content" tabIndex={-1} className={APP_MAIN_FRAME}>
        {children}
      </main>
    </div>
  );
}
