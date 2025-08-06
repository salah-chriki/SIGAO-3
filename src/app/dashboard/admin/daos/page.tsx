
'use client';

import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { FolderKanban, FileText, PlusCircle } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import type { ProjectStage } from '@/lib/types';
import { useUserStore } from '@/stores/user-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { STAGES, stageVariantMap, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';

function AdminDaosPage() {
  const { projects } = useProjectStore();
  const { allUsers } = useUserStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const [filters, setFilters] = useState({
    search: '',
    directionId: 'all',
    stage: 'all',
    projectMaster: 'all',
  });

  const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);
  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);
  const stages = useMemo(() => ['all', ...STAGES], []);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
        const searchLower = filters.search.toLowerCase();
        const nameMatch = p.name.toLowerCase().includes(searchLower);
        const refMatch = p.dao.reference?.toLowerCase().includes(searchLower);

        if (filters.search && !nameMatch && !refMatch) return false;
        if (filters.directionId !== 'all' && p.directionId !== filters.directionId) return false;
        if (filters.stage !== 'all' && p.stage !== filters.stage) return false;
        if (filters.projectMaster !== 'all') {
          if (filters.projectMaster === 'none') {
            if (p.projectMasterId) return false;
          } else {
            if (p.projectMasterId !== filters.projectMaster) return false;
          }
        }
        
        return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [projects, filters]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-center gap-4">
                <FolderKanban className="w-8 h-8 text-primary" />
                <div>
                    <CardTitle>Supervision des DAOs ({filteredProjects.length})</CardTitle>
                    <CardDescription>Vue d'ensemble de tous les appels d'offres. Utilisez les filtres pour affiner votre recherche.</CardDescription>
                </div>
            </div>
             <Button asChild>
                <TransitionLink href="/daos/new">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Nouveau DAO
                </TransitionLink>
            </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
            <div className="grid gap-2 flex-1">
                <Label htmlFor="search-filter">Recherche</Label>
                <Input
                    id="search-filter"
                    placeholder="Titre, référence..."
                    value={filters.search}
                    onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                />
            </div>
            <div className="grid gap-2 flex-1">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select value={filters.directionId} onValueChange={(value) => setFilters(prev => ({ ...prev, directionId: value }))}>
                    <SelectTrigger id="direction-filter"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Toutes les directions</SelectItem>
                        {directions.filter(d=> d.id !== 'dir-admin').map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2 flex-1">
                <Label htmlFor="stage-filter">Étape</Label>
                <Select value={filters.stage} onValueChange={(value) => setFilters(prev => ({ ...prev, stage: value }))}>
                    <SelectTrigger id="stage-filter"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Toutes les étapes</SelectItem>
                        {stages.slice(1).map(s => <SelectItem key={s} value={s}>{STAGE_DISPLAY_NAMES[s as ProjectStage]}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2 flex-1">
                <Label htmlFor="pm-filter">Projet</Label>
                <Select value={filters.projectMaster} onValueChange={(value) => setFilters(prev => ({ ...prev, projectMaster: value }))}>
                    <SelectTrigger id="pm-filter"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tous les projets</SelectItem>
                        <SelectItem value="none">Aucun</SelectItem>
                        {projectMasters.map(pm => <SelectItem key={pm.id} value={pm.id}>{pm.title}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
        </div>
        <ScrollArea className="h-[520px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Référence</TableHead>
                <TableHead>Titre du DAO</TableHead>
                <TableHead>Projet</TableHead>
                <TableHead>Initiateur</TableHead>
                <TableHead>Direction / Division</TableHead>
                <TableHead>Date Lancement</TableHead>
                <TableHead>Étape Actuelle</TableHead>
                <TableHead>Attributaire</TableHead>
                <TableHead>Statut Exécution</TableHead>
                <TableHead>Documents</TableHead>
                <TableHead className="text-right">Budget (MAD)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.length > 0 ? filteredProjects.map((p) => {
                  const projectMaster = projectMasters.find(pm => pm.id === p.projectMasterId);
                  const initiator = userMap.get(p.initiatorId);
                  const awardedBid = p.awardedBidId ? p.bids?.find(b => b.id === p.awardedBidId) : null;
                return (
                    <TableRow key={p.id}>
                        <TableCell className="font-mono text-xs whitespace-nowrap">{p.dao.reference || '-'}</TableCell>
                        <TableCell className="font-medium">
                            <TransitionLink href={`/daos/${p.id}`} className="hover:underline">
                            {p.name}
                            </TransitionLink>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                            {projectMaster ? (
                                <TransitionLink href={`/projects-cadres/${projectMaster.id}`} className="hover:underline">{projectMaster.title}</TransitionLink>
                            ) : '-'}
                        </TableCell>
                        <TableCell>
                            <div className="flex flex-col">
                                <span>{p.initiatorName}</span>
                                {initiator && <Badge variant="outline" className="w-fit mt-1">{initiator.role}</Badge>}
                            </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {directionMap.get(p.directionId) || p.directionId} &gt; {divisionMap.get(p.divisionId) || p.divisionId}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                            {p.dao.expectedLaunchDate ? format(new Date(p.dao.expectedLaunchDate), 'dd/MM/yyyy', { locale: fr }) : '-'}
                        </TableCell>
                        <TableCell><Badge variant={stageVariantMap[p.stage] || 'secondary'}>{STAGE_DISPLAY_NAMES[p.stage]}</Badge></TableCell>
                        <TableCell className="font-medium">{awardedBid ? awardedBid.companyName : '-'}</TableCell>
                        <TableCell>{p.execution?.status ? <Badge variant="secondary">{p.execution.status}</Badge> : '-'}</TableCell>
                         <TableCell>
                            {p.dao.documents && p.dao.documents.length > 0 ? (
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <Button variant="outline" size="sm" className="gap-2">
                                            <FileText className="h-4 w-4"/>
                                            {p.dao.documents.length}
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
                        <TableCell className="text-right font-semibold whitespace-nowrap">{p.dao.estimatedBudget.toLocaleString('fr-FR')}</TableCell>
                    </TableRow>
                )
              }) : (
                <TableRow>
                    <TableCell colSpan={11} className="h-24 text-center">
                        Aucun DAO ne correspond aux filtres actuels.
                    </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

export default withAuth(AdminDaosPage, ['Admin']);
