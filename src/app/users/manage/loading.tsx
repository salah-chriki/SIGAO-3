import { FormPageSkeleton } from '@/components/ui/loading-skeletons';

export default function Loading() {
  return <FormPageSkeleton label="Chargement du formulaire utilisateur" fields={8} />;
}
