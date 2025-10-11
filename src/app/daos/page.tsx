'use client';

import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FolderKanban, FileText, AlertCircle, RefreshCw, Database, PlusCircle, ArrowLeft, List, Download, Filter } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import type { ProjectStage } from '@/lib/types';
import type { ProjectSummary } from '@/models/project';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useMemo, useState, useEffect, useRef } from 'react';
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
import { FilterSkeleton } from '@/components/ui/loading-skeletons/filter-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { exportToCSV, exportToExcel, formatProjectDataForExport } from '@/lib/export-utils';

// Loading skeleton component for the table that matches the actual table structure
function AdminDaosTableSkeleton() {
  const tableRows = 8;
  
  return (
    <Table 
      role="status" 
      aria-busy="true" 
      aria-label="Chargement des données des DAOs"
    >
      {/* Table header skeleton */}
      <TableHeader className="bg-muted sticky top-0">
        <TableRow>
          <TableHead className="w-[120px]">
            <Skeleton className="h-4 w-16 rounded-full" />
          </TableHead>
          <TableHead className="w-[250px]">
            <Skeleton className="h-4 w-24 rounded-full" />
          </TableHead>
          <TableHead className="w-[200px]">
            <Skeleton className="h-4 w-16 rounded-full" />
          </TableHead>
          <TableHead className="w-[150px]">
            <Skeleton className="h-4 w-20 rounded-full" />
          </TableHead>
          <TableHead className="w-[150px]">
            <Skeleton className="h-4 w-24 rounded-full" />
          </TableHead>
          <TableHead className="w-[150px]">
            <Skeleton className="h-4 w-24 rounded-full" />
          </TableHead>
          <TableHead className="w-[120px]">
            <Skeleton className="h-4 w-20 rounded-full" />
          </TableHead>
          <TableHead className="w-[100px]">
            <Skeleton className="h-4 w-16 rounded-full" />
          </TableHead>
          <TableHead className="w-[120px] text-right">
            <Skeleton className="h-4 w-20 rounded-full ml-auto" />
          </TableHead>
          <TableHead className="w-[100px]">
            <Skeleton className="h-4 w-16 rounded-full" />
          </TableHead>
        </TableRow>
      </TableHeader>
      
      {/* Table body skeleton */}
      <TableBody>
        {Array.from({ length: tableRows }).map((_, rowIndex) => (
          <TableRow key={rowIndex} className="hover:bg-muted/50">
            <TableCell>
              <Skeleton className="h-4 w-16 rounded-full" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-32 rounded-full" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-24 rounded-full" />
            </TableCell>
            <TableCell>
              <div className="flex flex-col gap-1">
                <Skeleton className="h-4 w-20 rounded-full" />
                <Skeleton className="h-5 w-12 rounded-full mt-1" />
              </div>
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-20 rounded-full" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-6 w-20 rounded-full" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-16 rounded-full" />
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-4 rounded-full" />
                <Skeleton className="h-4 w-4 rounded-full" />
              </div>
            </TableCell>
            <TableCell className="text-right">
              <Skeleton className="h-4 w-20 rounded-full ml-auto" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-16 rounded-full" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// Combined loading skeleton for the entire page
function AdminDaosPageSkeleton() {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <FolderKanban className="w-8 h-8 text-primary" />
            <div>
              <CardTitle>Supervision des DAOs</CardTitle>
              <CardDescription>
                Vue d'ensemble de tous les appels d'offres. Utilisez les filtres pour affiner votre recherche.
              </CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          <FilterSkeleton filters={5} />
          <div className="rounded-md border">
            <AdminDaosTableSkeleton />
          </div>
        </div>
      </CardContent>
    </Card>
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
    summaryProjects,
    fetchSummary,
    _summaryLoading,
    _summaryError,
    _summaryHydrated
  } = useProjectStore();
  const { user, allUsers } = useAuthStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const router = useRouter();
  const { toast } = useToast();
  const contentRef = useRef<HTMLDivElement>(null);
  const [tableHeight, setTableHeight] = useState('520px');

  // Fetch admin summary data on component mount
  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Calculate table height based on available window space
  useEffect(() => {
    const calculateTableHeight = () => {
      if (contentRef.current) {
        // Get the available height from the current position to the bottom of the viewport
        const rect = contentRef.current.getBoundingClientRect();
        const availableHeight = window.innerHeight - rect.top - 40; // 40px for padding/margins
        setTableHeight(`${Math.max(300, availableHeight)}px`); // Minimum 300px height
      }
    };

    // Initial calculation
    calculateTableHeight();

    // Recalculate on window resize
    window.addEventListener('resize', calculateTableHeight);
    
    // Recalculate after a short delay to ensure rendering is complete
    const timer = setTimeout(calculateTableHeight, 100);

    return () => {
      window.removeEventListener('resize', calculateTableHeight);
      clearTimeout(timer);
    };
  }, []);

  // Retry function that resets the hydrated state to force refetch
  const handleRetry = () => {
    // Reset the hydrated state in the store to force a refetch
    useProjectStore.setState({
      _summaryHydrated: false,
      _summaryError: null
    });
    fetchSummary();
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

  // Filter section is always visible now
  // Optimized project masters list for filtering
  const availableProjectMasters = useMemo(() => {
    const usedProjectMasterIds = new Set(
      summaryProjects
        .filter((p): p is ProjectSummary & { projectMasterId: string } => !!p.projectMasterId)
        .map(p => p.projectMasterId)
    );
    return projectMasters.filter(pm => usedProjectMasterIds.has(pm.id));
  }, [summaryProjects, projectMasters]);

  // Optimized directions list for filtering
  const availableDirections = useMemo(() => {
    const usedDirectionIds = new Set(summaryProjects.map(p => p.directionId));
    return directions.filter(d => d.id !== 'dir-admin' && usedDirectionIds.has(d.id));
  }, [summaryProjects, directions]);

  // Optimized stages list for filtering
  const availableStages = useMemo(() => {
    const usedStages = new Set(summaryProjects.map(p => p.stage));
    return STAGES.filter(stage => usedStages.has(stage));
  }, [summaryProjects]);

  // Optimized filtering logic for ProjectSummary data structure
  const filteredProjects = useMemo((): ProjectSummary[] => {
    if (!summaryProjects.length) return [];

    return summaryProjects.filter((p: ProjectSummary) => {
      // Search filtering - optimized for ProjectSummary structure
      // Searches across project name, DAO reference, and initiator name
      if (filters.search) {
        const searchLower = filters.search.toLowerCase().trim();
        if (searchLower) {
          const nameMatch = p.name.toLowerCase().includes(searchLower);
          const refMatch = p.dao.reference?.toLowerCase().includes(searchLower) || false;
          const initiatorMatch = p.initiator?.name.toLowerCase().includes(searchLower) || false;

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

      // Project master filtering - optimized for ProjectSummary structure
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
  }, [summaryProjects, filters.search, filters.directionId, filters.stage, filters.projectMaster]);

  // Export functions
  const handleExportCSV = () => {
    try {
      const data = formatProjectDataForExport(filteredProjects);
      exportToCSV(data, 'daos-direction');
      toast({
        title: "Export réussi",
        description: "Les données ont été exportées au format CSV.",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erreur d'export",
        description: "Impossible d'exporter les données au format CSV.",
      });
    }
  };

  const handleExportExcel = () => {
    try {
      const data = formatProjectDataForExport(filteredProjects);
      exportToExcel(data, 'daos-direction');
      toast({
        title: "Export réussi",
        description: "Les données ont été exportées au format Excel.",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erreur d'export",
        description: "Impossible d'exporter les données au format Excel.",
      });
    }
  };

  // Show loading state
  if (_summaryLoading && !_summaryHydrated) {
    return <AdminDaosPageSkeleton />;
  }

  // Show error state
  if (_summaryError && !_summaryLoading) {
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
          <AdminDaosError error={_summaryError} onRetry={handleRetry} />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 h-full flex flex-col">
      {user?.role == 'ST' && user.projectAccesses && user.projectAccesses.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Retour</span>
            </Button>
            <div className="space-y-1">
              <h1 className="text-3xl md:text-4xl font-bold font-headline">Appels d'Offres</h1>
              <p className="text-lg text-muted-foreground">Liste de tous les DAOs pour vos directions et divisions.</p>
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
      <Card className="flex-1 flex flex-col">
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            {user?.role !== 'ST' ? (
              <div className="flex items-center gap-4">
                <FolderKanban className="w-8 h-8 text-primary" />
                <div>
                  <CardTitle className="flex items-center gap-2">
                    Supervision des DAOs 
                    <Badge variant="secondary" className="text-sm">
                      {filteredProjects.length}
                    </Badge>
                    {_summaryLoading && (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    )}
                  </CardTitle>
                  <CardDescription>
                    Vue d'ensemble de tous les appels d'offres. Utilisez les filtres pour affiner votre recherche.
                  </CardDescription>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <List className="w-8 h-8 text-primary" />
                <div>
                  <CardTitle>DAOs de vos Directions et Divisions</CardTitle>
                  <CardDescription>Liste de tous les DAOs de vos directions et divisions, triés par date de création.</CardDescription>
                </div>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col" ref={contentRef}>
          {/* Filter section is always visible now */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-6 p-4 border rounded-lg bg-muted/50">
            <div className="space-y-2">
              <Label htmlFor="search-filter">Recherche</Label>
              <Input
                id="search-filter"
                placeholder="Titre, référence..."
                value={filters.search}
                onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
              />
            </div>
            {user?.role !== 'ST' && (
              <div className="space-y-2">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select value={filters.directionId} onValueChange={(value) => setFilters(prev => ({ ...prev, directionId: value }))}>
                  <SelectTrigger id="direction-filter">
                    <SelectValue placeholder="Sélectionner une direction" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {availableDirections.map(d => (
                      <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="stage-filter">Étape</Label>
              <Select value={filters.stage} onValueChange={(value) => setFilters(prev => ({ ...prev, stage: value }))}>
                <SelectTrigger id="stage-filter">
                  <SelectValue placeholder="Sélectionner une étape" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les étapes</SelectItem>
                  {availableStages.map(s => (
                    <SelectItem key={s} value={s}>{STAGE_DISPLAY_NAMES[s as ProjectStage]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pm-filter">Projet</Label>
              <Select value={filters.projectMaster} onValueChange={(value) => setFilters(prev => ({ ...prev, projectMaster: value }))}>
                <SelectTrigger id="pm-filter">
                  <SelectValue placeholder="Sélectionner un projet" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les projets</SelectItem>
                  <SelectItem value="none">Aucun</SelectItem>
                  {availableProjectMasters.map(pm => (
                    <SelectItem key={pm.id} value={pm.id}>{pm.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 flex flex-col justify-end">
              <Label>Export</Label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleExportCSV} className="flex-1">
                  <Download className="h-4 w-4 mr-1" />
                  CSV
                </Button>
                <Button variant="outline" size="sm" onClick={handleExportExcel} className="flex-1">
                  <Download className="h-4 w-4 mr-1" />
                  Excel
                </Button>
              </div>
            </div>
          </div>

          {filteredProjects.length > 0 ? (
            <div className="rounded-md border flex-1 flex flex-col">
              <ScrollArea className="flex-1" style={{ height: tableHeight }}>
                <Table>
                  <TableHeader className="bg-muted sticky top-0">
                    <TableRow>
                      <TableHead className="w-[120px]">Référence</TableHead>
                      <TableHead className="w-[250px]">Titre du DAO</TableHead>
                      <TableHead className="w-[200px]">Projet</TableHead>
                      <TableHead className="w-[150px]">Initiateur</TableHead>
                      <TableHead className="w-[150px]">Direction / Division</TableHead>
                      <TableHead className="w-[150px]">Étape Actuelle</TableHead>
                      <TableHead className="w-[120px]">Date prévue</TableHead>                  
                      <TableHead className="w-[100px]">Documents</TableHead>
                      <TableHead className="w-[120px] text-right">Budget (MAD)</TableHead>
                      <TableHead className="w-[100px]">Créé le</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProjects.map((p: ProjectSummary) => {
                      return (
                        <TableRow 
                          key={p.id} 
                          className="hover:bg-muted/50 cursor-pointer"
                          onClick={() => router.push(`/dao/${p.id}`)}
                        >
                          <TableCell className="font-mono text-xs whitespace-nowrap">{p.dao.reference || '-'}</TableCell>
                          <TableCell className="font-medium max-w-[250px] truncate" title={p.name}>
                            {p.name}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate" title={p.projectMaster?.title || '-'}>
                            {p.projectMaster ? p.projectMaster.title : '-'}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span>{p.initiator?.name || '-'}</span>
                              {p.initiator && (
                                <Badge variant="outline" className="w-fit mt-1">
                                  {p.initiator.role}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {p.directionAbbreviation} &gt; {p.divisionAbbreviation}
                          </TableCell>                        
                          <TableCell>
                            <Badge variant={stageVariantMap[p.stage] || 'secondary'}>
                              {STAGE_DISPLAY_NAMES[p.stage]}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {p.dao.expectedLaunchDate ? 
                              format(new Date(p.dao.expectedLaunchDate), 'dd/MM/yyyy', { locale: fr }) : 
                              '-'
                            }
                          </TableCell>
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
                          <TableCell className="text-right font-semibold whitespace-nowrap">
                            {p.dao.estimatedBudget.toLocaleString('fr-FR')}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {p.createdAt ? 
                              format(new Date(p.createdAt), 'dd/MM/yyyy', { locale: fr }) : 
                              '-'
                            }
                          </TableCell>                
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          ) : (
            <div className="text-center py-16 border-2 border-dashed rounded-lg flex-1 flex flex-col items-center justify-center">
              <Database className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Aucun Résultat</h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                Aucun projet ne correspond aux filtres actuels. Essayez de modifier vos critères de recherche.
              </p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => setFilters({
                  search: '',
                  directionId: 'all',
                  stage: 'all',
                  projectMaster: 'all',
                })}
              >
                Réinitialiser les filtres
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(AdminDaosPage, ['Admin', 'ST', 'SM']);