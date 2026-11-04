import { SplashSkeleton } from '@/components/ui/loading-skeletons';

// Catch-all for routes without their own loading.tsx (home redirect, logout, session expired, unauthorized)
export default function Loading() {
  return <SplashSkeleton />;
}
