import { Header } from '@/components/layout/header';
import { PROFILE_MAIN_FRAME } from '@/lib/page-frames';

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main id="main-content" tabIndex={-1} className={PROFILE_MAIN_FRAME}>
        <div className="w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
