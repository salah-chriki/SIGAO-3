import { Header } from '@/components/layout/header';
import { APP_MAIN_FRAME } from '@/lib/page-frames';
import { ReportsNav } from '@/components/admin/reports/reports-nav';

export default function ReportsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main id="main-content" tabIndex={-1} className={APP_MAIN_FRAME}>
        <ReportsNav />
        {children}
      </main>
    </div>
  );
}
