import { KeyRound } from 'lucide-react';
import { AuthCardSkeleton } from '@/components/ui/loading-skeletons';

export default function Loading() {
  return <AuthCardSkeleton label="Chargement de la réinitialisation" icon={KeyRound} fields={2} trailingButton />;
}
