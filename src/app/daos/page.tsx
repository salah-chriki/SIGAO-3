
'use client';

import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { FolderKanban, FileText, AlertCircle, RefreshCw, Database, PlusCircle, ArrowLeft, List } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import type { ProjectStage } from '@/lib/types';
import type { ProjectAdminSummary } from '@/models/project';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useMemo, useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { STAGES, stageVariantMap, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';

// Loading skeleton component for the table
function AdminDaosTableSkeleton() {
  return (
    <div className="space-y-4">
      {/* Filters skeleton */}
      <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
        <div className="grid gap-2 flex-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="grid gap-2 flex-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="grid gap-2 flex-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="grid gap-2 flex-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      
      {/* Table skeleton */}
      <div className="border rounded-lg">
        <div className="p-4 border-b">
          <div className="flex gap-4">
            {Array.from({ length: 11 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-40" />
            ))}
          </div>
        </div>
        <div className="space-y-2 p-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              {Array.from({ length: 11 }).map((_, j) => (
                <Skeleton key={j} className="h-8 w-40" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Error display component
interface AdminDaosErrorProps {
  error: string;
  onRetry: () => void;
}

function AdminDaosError({ error, onRetry }: AdminDaosErrorProps) {
  return (
    <Alert variant="destructive" className="my-6">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Erreur de chargement</AlertTitle>
      <AlertDescription className="mt-2">
        <p className="mb-3">{error}</p>
        <Button 
          variant="outline" 
          size="sm" 
          onClick={onRetry}
          className="gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Réessayer
        </Button>
      </AlertDescription>
    </Alert>
  );
}

// Empty state component
function AdminDaosEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Database className="h-12 w-12 text-muted-foreground mb-4" />
      <h3 className="text-lg font-semibold mb-2">Aucun DAO disponible</h3>
      <p className="text-muted-foreground max-w-md">
        Il n'y a actuellement aucun appel d'offres à afficher. 
        Les DAOs apparaîtront ici une fois qu'ils seront créés.
      </p>
    </div>
  );
}

function AdminDaosPage() {
  const { 
    adminSummaryProjects, 
    fetchAdminSummary, 
    _adminSummaryLoading, 
    _adminSummaryError,
    _adminSummaryHydrated 
  } = useProjectStore();
  const { user, allUsers } = useAuthStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const router = useRouter();
  const { toast } = useToast();

  // Fetch admin summary data on component mount
  useEffect(() => {
    fetchAdminSummary();
  }, [fetchAdminSummary]);

  // Show error toast when fetch fails
  useEffect(() => {
    if (_adminSummaryError && _adminSummaryHydrated) {
      toast({
        variant: "destructive",
        title: "Erreur de chargement",
        description: _adminSummaryError,
      });
    }
  }, [_adminSummaryError, _adminSummaryHydrated, toast]);

  // Show success toast when data is successfully loaded after an error or refresh
  useEffect(() => {
    if (_adminSummaryHydrated && !_adminSummaryError && !_adminSummaryLoading && adminSummaryProjects.length > 0) {
      // Only show success toast if this is a refresh (not initial load)
      const isRefresh = sessionStorage.getItem('admin-daos-refresh') === 'true';
      if (isRefresh) {
        toast({
          title: "Données actualisées",
          description: `${adminSummaryProjects.length} DAOs chargés avec succès.`,
        });
        sessionStorage.removeItem('admin-daos-refresh');
      }
    }
  }, [_adminSummaryHydrated, _adminSummaryError, _adminSummaryLoading, adminSummaryProjects.length, toast]);

  // Retry function that resets the hydrated state to force refetch
  const handleRetry = () => {
    sessionStorage.setItem('admin-daos-refresh', 'true');
    // Reset the hydrated state in the store to force a refetch
    useProjectStore.setState({ 
      _adminSummaryHydrated: false, 
      _adminSummaryError: null 
    });
    fetchAdminSummary();
  };

  // Manual refresh function
  const handleRefresh = () => {
    sessionStorage.setItem('admin-daos-refresh', 'true');
    useProjectStore.setState({ 
      _adminSummaryHydrated: false, 
      _adminSummaryError: null 
    });
    fetchAdminSummary();
  };

  const [filters, setFilters] = useState<{
    search: string;
    directionId: string;
    stage: string;
    projectMaster: string;
  }>({
    search: '',
    directionId: 'all',
    stage: 'all',
    projectMaster: 'all',
  });

  // Optimized maps for ProjectAdminSummary data structure
  const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);
  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);
  // Optimized project masters list for filtering
  const availableProjectMasters = useMemo(() => {
    const usedProjectMasterIds = new Set(
      adminSummaryProjects
        .filter((p): p is ProjectAdminSummary & { projectMasterId: string } => !!p.projectMasterId)
        .map(p => p.projectMasterId)
    );
    return projectMasters.filter(pm => usedProjectMasterIds.has(pm.id));
  }, [adminSummaryProjects, projectMasters]);

  // Optimized directions list for filtering
  const availableDirections = useMemo(() => {
    const usedDirectionIds = new Set(adminSummaryProjects.map(p => p.directionId));
    return directions.filter(d => d.id !== 'dir-admin' && usedDirectionIds.has(d.id));
  }, [adminSummaryProjects, directions]);

  // Optimized stages list for filtering
  const availableStages = useMemo(() => {
    const usedStages = new Set(adminSummaryProjects.map(p => p.stage));
    return STAGES.filter(stage => usedStages.has(stage));
  }, [adminSummaryProjects]);

  // Optimized filtering logic for ProjectAdminSummary data structure
  const filteredProjects = useMemo((): ProjectAdminSummary[] => {
    if (!adminSummaryProjects.length) return [];
    
    return adminSummaryProjects.filter((p: ProjectAdminSummary) => {
        // Search filtering - optimized for ProjectAdminSummary structure
        // Searches across project name, DAO reference, and initiator name
        if (filters.search) {
          const searchLower = filters.search.toLowerCase().trim();
          if (searchLower) {
            const nameMatch = p.name.toLowerCase().includes(searchLower);
            const refMatch = p.dao.reference?.toLowerCase().includes(searchLower) || false;
            const initiatorMatch = p.initiatorName.toLowerCase().includes(searchLower);
            
            if (!nameMatch && !refMatch && !initiatorMatch) return false;
          }
        }
        
        // Direction filtering - using optimized data structure
        if (filters.directionId !== 'all' && p.directionId !== filters.directionId) {
          return false;
        }
        
        // Stage filtering - using optimized data structure
        if (filters.stage !== 'all' && p.stage !== filters.stage) {
          return false;
        }
        
        // Project master filtering - optimized for ProjectAdminSummary structure
        // Handles both "none" (no project master) and specific project master selection
        if (filters.projectMaster !== 'all') {
          if (filters.projectMaster === 'none') {
            if (p.projectMasterId) return false;
          } else {
            if (p.projectMasterId !== filters.projectMaster) return false;
          }
        }
        
        return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [adminSummaryProjects, filters.search, filters.directionId, filters.stage, filters.projectMaster]);

  // Show loading state
  if (_adminSummaryLoading && !_adminSummaryHydrated) {
    return (
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <FolderKanban className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>Supervision des DAOs</CardTitle>
                <CardDescription>Chargement des données...</CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <AdminDaosTableSkeleton />
        </CardContent>
      </Card>
    );
  }

  // Show error state
  if (_adminSummaryError && !_adminSummaryLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <FolderKanban className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>Supervision des DAOs</CardTitle>
                <CardDescription>Une erreur est survenue lors du chargement</CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <AdminDaosError error={_adminSummaryError} onRetry={handleRetry} />
        </CardContent>
      </Card>
    );
  }

  // Show empty state when no data is available
  if (_adminSummaryHydrated && adminSummaryProjects.length === 0 && !_adminSummaryLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <FolderKanban className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>Supervision des DAOs (0)</CardTitle>
                <CardDescription>Vue d'ensemble de tous les appels d'offres</CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <AdminDaosEmptyState />
        </CardContent>
      </Card>
    );
  }

  const directionAbbr = directionMap.get(user?.directionId || '') || "votre direction";

  return (
    <div className="space-y-6">
      {user?.role == 'ST' && (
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
            <TransitionLink href="/dao/new">
              <PlusCircle className="mr-2 h-4 w-4" />
              Nouveau DAO
            </TransitionLink>
          </Button>
        </div>
      )}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            {user?.role !== 'ST' ? <div className="flex items-center gap-4">
              <FolderKanban className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>
                  Supervision des DAOs ({filteredProjects.length})
                  {_adminSummaryLoading && (
                    <RefreshCw className="inline-block ml-2 h-4 w-4 animate-spin" />
                  )}
                </CardTitle>
                <CardDescription>Vue d'ensemble de tous les appels d'offres. Utilisez les filtres pour affiner votre recherche.</CardDescription>
              </div>
            </div> : <div className="flex items-center gap-4">
              <List className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>DAOs de la Direction</CardTitle>
                <CardDescription>Liste de tous les DAOs de votre direction, triés par date de création.</CardDescription>
              </div>
            </div>
            }

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={_adminSummaryLoading}
                className="gap-2"
              >
                <RefreshCw className={`h-4 w-4 ${_adminSummaryLoading ? 'animate-spin' : ''}`} />
                Actualiser
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {user?.role !== 'ST' && (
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
                    {availableDirections.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 flex-1">
                <Label htmlFor="stage-filter">Étape</Label>
                <Select value={filters.stage} onValueChange={(value) => setFilters(prev => ({ ...prev, stage: value }))}>
                  <SelectTrigger id="stage-filter"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les étapes</SelectItem>
                    {availableStages.map(s => <SelectItem key={s} value={s}>{STAGE_DISPLAY_NAMES[s as ProjectStage]}</SelectItem>)}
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
                    {availableProjectMasters.map(pm => <SelectItem key={pm.id} value={pm.id}>{pm.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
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
                {filteredProjects.length > 0 ? filteredProjects.map((p: ProjectAdminSummary) => {
                  const projectMaster = projectMasters.find(pm => pm.id === p.projectMasterId);
                  const initiator = userMap.get(p.initiatorId);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs whitespace-nowrap">{p.dao.reference || '-'}</TableCell>
                      <TableCell className="font-medium">
                        <TransitionLink href={`/dao/${p.id}`} className="hover:underline">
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
                      <TableCell className="font-medium">{p.awardedBid ? p.awardedBid.companyName : '-'}</TableCell>
                      <TableCell>{p.execution?.status ? <Badge variant="secondary">{p.execution.status}</Badge> : '-'}</TableCell>
                      <TableCell>
                        {p.dao.documentsCount > 0 ? (
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4" />
                            <span>{p.dao.documentsCount}</span>
                          </div>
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
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <FileText className="h-8 w-8" />
                        <p>Aucun DAO ne correspond aux filtres actuels.</p>
                        <p className="text-sm">Essayez de modifier vos critères de recherche.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(AdminDaosPage, ['Admin', 'ST']);
