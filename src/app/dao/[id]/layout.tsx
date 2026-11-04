import { Header } from '@/components/layout/header';

export default function DaoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <Header />
      {/* Each page renders its own <main>; a second one here nested them */}
      {children}
    </div>
  );
}
