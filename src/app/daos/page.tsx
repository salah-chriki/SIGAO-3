
'use client';

import { useProjectStore } from '@/stores/project-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, List, FileText, PlusCircle } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { useDirectionStore } from '@/stores/direction-store';
import { stageVariantMap, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { useUserStore } from '@/stores/user-store';

function DaosLoadingSkeleton() {
    return (
        <Card>
            <CardHeader>
                <div className="flex items-center gap-4">
                    <Skeleton className="w-8 h-8 rounded-full" />
                    <div>
                        <Skeleton className="h-6 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <div className="space-y-2">
                    {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                </div>
            </CardContent>
        </Card>
    )
}


function DaosPage() {
  const router = useRouter();
  const { projects, _hydrated } = useProjectStore();
  const { user } = useAuthStore();
  const { allUsers } = useUserStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  
  const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);
  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);

  const directionProjects = useMemo(() => {
    if (!user?.directionId) return [];
    return projects.filter(p => p.directionId === user.directionId)
                   .sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [projects, user]);

  if (!_hydrated || !user) {
    return <DaosLoadingSkeleton />;
  }
  
  const directionAbbr = directionMap.get(user.directionId || '') || "votre direction";

  return (
    <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
                    <ArrowLeft className="h-5 w-5" />
                    <span className="sr-only">Retour</span>
                </Button>
                <div className="space-y-1">
                    <h1 className="text-3xl md:text-4xl font-bold font-headline">Appels d'Offres</h1>
                    <p className="text-lg text-muted-foreground">Liste de tous les DAOs pour la direction {directionAbbr}.</p>
                </div>
            </div>
            <Button asChild>
                    <TransitionLink href="/daos/new">
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Nouveau DAO
                    </TransitionLink>
            </Button>
        </div>
      <Card>
        <CardHeader>
            <div className="flex items-center gap-4">
                <List className="w-8 h-8 text-primary" />
                <div>
                    <CardTitle>DAOs de la Direction</CardTitle>
                    <CardDescription>Liste de tous les DAOs de votre direction, triés par date de création.</CardDescription>
                </div>
            </div>
        </CardHeader>
        <CardContent>
            {directionProjects.length > 0 ? (
                <ScrollArea className="h-[600px]">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Référence</TableHead>
                                <TableHead>Titre du DAO</TableHead>
                                <TableHead>Projet</TableHead>
                                <TableHead>Initiateur</TableHead>
                                <TableHead>Documents</TableHead>
                                <TableHead>Étape Actuelle</TableHead>
                                <TableHead className="text-right">Budget (MAD)</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                        {directionProjects.map((p) => {
                            const projectMaster = projectMasters.find(pm => pm.id === p.projectMasterId);
                            const initiator = userMap.get(p.initiatorId);
                            return (
                                <TableRow key={p.id}>
                                    <TableCell className="font-mono text-xs">{p.dao.reference || '-'}</TableCell>
                                    <TableCell className="font-medium">
                                        <TransitionLink href={`/daos/${p.id}`} className="hover:underline">
                                        {p.name}
                                        </TransitionLink>
                                    </TableCell>
                                    <TableCell className="text-xs text-muted-foreground">
                                        {projectMaster ? (
                                            <TransitionLink href={`/projects-cadres/${projectMaster.id}`} className="hover:underline">{projectMaster.title}</TransitionLink>
                                        ) : 'N/A'}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span>{p.initiatorName}</span>
                                            {initiator && <Badge variant="outline" className="w-fit mt-1">{initiator.role}</Badge>}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {p.dao.documents && p.dao.documents.length > 0 ? (
                                            <Dialog>
                                                <DialogTrigger asChild>
                                                    <Button variant="outline" size="sm" className="gap-2">
                                                        <FileText className="h-4 w-4"/>
                                                        {p.dao.documents.length} fichier(s)
                                                    </Button>
                                                </DialogTrigger>
                                                <DialogContent>
                                                    <DialogHeader>
                                                        <DialogTitle>Documents pour: {p.name}</DialogTitle>
                                                    </DialogHeader>
                                                    <DaoDocumentList documents={p.dao.documents} />
                                                </DialogContent>
                                            </Dialog>
                                        ) : (
                                            '-'
                                        )}
                                    </TableCell>
                                    <TableCell><Badge variant={stageVariantMap[p.stage] || 'secondary'}>{STAGE_DISPLAY_NAMES[p.stage]}</Badge></TableCell>
                                    <TableCell className="text-right">{p.dao.estimatedBudget.toLocaleString('fr-FR')}</TableCell>
                                </TableRow>
                            );
                        })}
                        </TableBody>
                    </Table>
                </ScrollArea>
            ) : (
                <div className="text-center py-16 border-2 border-dashed rounded-lg">
                    <h3 className="text-xl font-semibold">Aucun DAO créé</h3>
                    <p className="text-muted-foreground mt-2">Aucun appel d'offres n'a encore été initié dans votre direction.</p>                    
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}


export default withAuth(DaosPage, ['ST', 'SM', 'CE', 'SB', 'SOR', 'TP']);
