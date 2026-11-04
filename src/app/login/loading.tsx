import { AuthCardSkeleton } from '@/components/ui/loading-skeletons';

export default function Loading() {
  return <AuthCardSkeleton label="Chargement de la connexion" fields={2} footer />;
}
