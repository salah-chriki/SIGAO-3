
'use client';

import { useProjectStore } from '@/stores/project-store';
import { LifecycleTracker } from '@/components/shared/lifecycle-tracker';
import { Header } from '@/components/layout/header';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { withAuth } from '@/hooks/withAuth';


function DaoLoadingSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-6 w-1/2" />
      </div>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

const AdminDaoView = dynamic(() => import('@/app/daos/[id]/components/admin-dao-view'), { loading: () => <DaoLoadingSkeleton /> });
const StDaoView = dynamic(() => import('@/app/daos/[id]/components/st-dao-view'), { loading: () => <DaoLoadingSkeleton /> });
const SmDaoView = dynamic(() => import('@/app/daos/[id]/components/sm-dao-view'), { loading: () => <DaoLoadingSkeleton /> });
const CeDaoView = dynamic(() => import('@/app/daos/[id]/components/ce-dao-view'), { loading: () => <DaoLoadingSkeleton /> });
const SbDaoView = dynamic(() => import('@/app/daos/[id]/components/sb-dao-view'), { loading: () => <DaoLoadingSkeleton /> });
const SorDaoView = dynamic(() => import('@/app/daos/[id]/components/sor-dao-view'), { loading: () => <DaoLoadingSkeleton /> });
const TpDaoView = dynamic(() => import('@/app/daos/[id]/components/tp-dao-view'), { loading: () => <DaoLoadingSkeleton /> });


function DaoDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  
  const { user } = useAuthStore();
  const {projects, fetchProjects, _hydrated} = useProjectStore();
  
  useEffect(() => {
    if (user) {
        fetchProjects();
    }
  }, [fetchProjects, user]);

  const project = projects.find(p => p.id === id);
  const isLoading = !_hydrated || !user;


  if (isLoading) {
    return (
      <div className="flex min-h-screen w-full flex-col bg-background">
        <Header />
        <main className="flex-1 space-y-8 p-4 md:p-8">
            <DaoLoadingSkeleton />
        </main>
      </div>
    );
  }
  
  if (!project) {
    return (
      <div className="flex min-h-screen w-full flex-col bg-background">
        <Header />
        <main className="flex-1 space-y-8 p-4 md:p-8">
            <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Erreur</AlertTitle>
                <AlertDescription>DAO avec l'ID '{id}' non trouvé.</AlertDescription>
            </Alert>
        </main>
      </div>
    );
  }

  const renderView = () => {
    if (!user) return <DaoLoadingSkeleton />;
    switch (user.role) {
        case 'Admin':
            return <AdminDaoView project={project} user={user} />;
        case 'ST':
            return <StDaoView project={project} user={user} />;
        case 'SM':
            return <SmDaoView project={project} user={user} />;
        case 'CE':
            return <CeDaoView project={project} user={user} />;
        case 'SB':
            return <SbDaoView project={project} user={user} />;
        case 'SOR':
            return <SorDaoView project={project} user={user} />;
        case 'TP':
            return <TpDaoView project={project} user={user} />;
        default:
            return <div>Aucune vue disponible pour votre rôle.</div>;
    }
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main className="flex-1 space-y-8 p-4 md:p-8">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
                <ArrowLeft className="h-5 w-5" />
                <span className="sr-only">Retour</span>
            </Button>
            <div className="space-y-1">
                <div className="flex items-center gap-4">
                    <h1 className="text-3xl md:text-4xl font-bold font-headline">{project.name}</h1>
                    {project.dao.reference && <Badge variant="outline" className="text-base font-mono">{project.dao.reference}</Badge>}
                </div>
                <p className="text-lg text-muted-foreground">{project.dao.title}</p>
            </div>
          </div>
          <Card className="shadow-lg">
              <CardContent className="p-4 md:p-6">
                <LifecycleTracker currentStage={project.stage} history={project.history} variant="full" />
              </CardContent>
          </Card>
          {renderView()}
      </main>
    </div>
  )
}

export default withAuth(DaoDetailsPage);

