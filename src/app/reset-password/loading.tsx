import { Lock } from 'lucide-react';
import { AuthCardSkeleton } from '@/components/ui/loading-skeletons';

export default function Loading() {
  return <AuthCardSkeleton label="Chargement de la page" icon={Lock} fields={2} />;
}
