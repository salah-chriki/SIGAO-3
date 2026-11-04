import { FormPageSkeleton } from '@/components/ui/loading-skeletons';
import { NEW_DAO_PAGE_FRAME } from '@/lib/page-frames';

// The layout gives only the header: the skeleton sits in the page's own frame
export default function Loading() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <main className={NEW_DAO_PAGE_FRAME}>
        <FormPageSkeleton label="Chargement du formulaire de création" fields={10} />
      </main>
    </div>
  );
}
