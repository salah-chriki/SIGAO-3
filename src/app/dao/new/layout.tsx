import { Header } from '@/components/layout/header';

export default function NewDaoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {children}
    </>
  );
}
