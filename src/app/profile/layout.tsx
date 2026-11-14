import { Header } from '@/components/layout/header';
import { APP_MAIN_FRAME } from '@/lib/page-frames';

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      {/* The same frame as the other pages: the profile used to float in the middle of the window, without a title */}
      <main id="main-content" tabIndex={-1} className={APP_MAIN_FRAME}>
        {/* Capped for reading but left-aligned, so the title lines up with the logo like on every other page */}
        <div className="w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
