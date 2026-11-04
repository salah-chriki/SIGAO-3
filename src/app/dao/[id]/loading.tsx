import { DaoDetailSkeleton } from '@/components/ui/loading-skeletons';
import { DAO_PAGE_FRAME } from '@/lib/page-frames';

// The layout gives only the header: the skeleton sits in the page's own frame
export default function Loading() {
  return (
    <main className={DAO_PAGE_FRAME}>
      <DaoDetailSkeleton />
    </main>
  );
}
