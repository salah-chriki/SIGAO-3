'use client';

import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  FolderKanban,
  FileText,
  AlertCircle,
  RefreshCw,
  Database,
  PlusCircle,
  ArrowLeft,
  List,
  Download,
  Filter,
} from 'lucide-react';
import { TransitionLink } from '@/components/shared/transition-link';
import type { ProjectStage } from '@/lib/types';
import type { ProjectSummary } from '@/models/project';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Suspense, memo, useMemo, useState, useEffect, useRef, useDeferredValue } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { STAGES, stageVariantMap, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { FilterSkeleton } from '@/components/ui/loading-skeletons/filter-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { exportToCSV, exportToExcel, formatProjectDataForExport } from '@/lib/export-utils';
import { formatDateTime } from '@/lib/formatDateTime';
import { isFlagOn } from '@/lib/feature-flags';
import { getProjectsSummaryPage, getProjectsSummaryFacets } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { Pagination } from '@/components/shared/pagination';
import { paginate } from '@/lib/pagination';
import { transformAndValidateProjectSummaryArray } from '@/models/project';

// Loading skeleton component for the table that matches the actual table structure
function AdminDaosTableSkeleton() {
  const tableRows = 8;

  return (
    <Table role="status" aria-busy="true" aria-label="Chargement des données des appels d'offres">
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
              <CardTitle>Supervision des appels d'offres</CardTitle>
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
        <Button variant="outline" size="sm" onClick={onRetry} className="gap-2">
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
      <h3 className="text-lg font-semibold mb-2">Aucun appel d'offres disponible</h3>
      <p className="text-muted-foreground max-w-md">
        Il n'y a actuellement aucun appel d'offres à afficher. Les appels d'offres apparaîtront ici une fois qu'ils
        seront créés.
      </p>
    </div>
  );
}

// One table row, memoized: typing in the search box re-renders the page, and without this every row
// re-rendered on each keystroke (search INP ~1.9 s at 500 rows; perf/FIXES.md, L4)
const DaoRow = memo(function DaoRow({ p }: { p: ProjectSummary }) {
  return (
    <TableRow>
      <TableCell className="font-mono whitespace-nowrap">{p.dao.reference || '-'}</TableCell>
      <TableCell className="min-w-[12rem] font-medium">
        <TransitionLink href={`/dao/${p.id}`} className="hover:underline">
          {p.name}
        </TransitionLink>
      </TableCell>
      <TableCell className="hidden min-w-[10rem] text-muted-foreground xl:table-cell">
        {p.projectMaster ? (
          <TransitionLink href={`/projects-cadres/${p.projectMaster.id}`} className="hover:underline">
            {p.projectMaster.title}
          </TransitionLink>
        ) : (
          '-'
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-col">
          <span>{p.initiator.name}</span>
          {p.initiator && (
            <Badge variant="outline" className="w-fit mt-1">
              {p.initiator.role}
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {p.directionAbbreviation} &gt; {p.divisionAbbreviation}
      </TableCell>
      <TableCell>
        <Badge variant={stageVariantMap[p.stage] || 'secondary'}>{STAGE_DISPLAY_NAMES[p.stage]}</Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {p.dao.expectedLaunchDate ? formatDateTime(p.dao.expectedLaunchDate, 'dd/MM/yyyy', false) : '-'}
      </TableCell>
      <TableCell className="hidden 2xl:table-cell">
        <span className="font-medium">{p.dao.lotsCount || 1}</span>
      </TableCell>
      <TableCell className="hidden 2xl:table-cell">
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
      <TableCell className="hidden whitespace-nowrap 2xl:table-cell">
        {p.createdAt ? formatDateTime(p.createdAt, 'dd/MM/yyyy') : '-'}
      </TableCell>
    </TableRow>
  );
});

function AdminDaosPage() {
  const { summaryProjects, fetchSummary, _summaryLoading, _summaryError, _summaryHydrated } = useProjectStore();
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
      _summaryError: null,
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
    const baseDirections = directions.filter(d => d.id !== 'dir-admin' && usedDirectionIds.has(d.id));

    return baseDirections;
  }, [summaryProjects, directions, user]);

  // Optimized stages list for filtering
  const availableStages = useMemo(() => {
    const usedStages = new Set(summaryProjects.map(p => p.stage));
    return STAGES.filter(stage => usedStages.has(stage));
  }, [summaryProjects]);

  // The table follows the filters as a deferred (interruptible) update, so a keystroke or select change
  // paints right away instead of waiting for up to 5,000 rows to re-filter and re-render
  const deferredFilters = useDeferredValue(filters);

  // Optimized filtering logic for ProjectSummary data structure
  const filteredProjects = useMemo((): ProjectSummary[] => {
    if (!summaryProjects.length) return [];

    return summaryProjects
      .filter((p: ProjectSummary) => {
        // Search filtering - optimized for ProjectSummary structure
        // Searches across project name, DAO reference, and initiator name
        if (deferredFilters.search) {
          const searchLower = deferredFilters.search.toLowerCase().trim();
          if (searchLower) {
            const nameMatch = p.name.toLowerCase().includes(searchLower);
            const refMatch = p.dao.reference?.toLowerCase().includes(searchLower) || false;
            const initiatorMatch = p.initiator?.name.toLowerCase().includes(searchLower) || false;

            if (!nameMatch && !refMatch && !initiatorMatch) return false;
          }
        }

        // Direction filtering - using optimized data structure
        if (deferredFilters.directionId !== 'all' && p.directionId !== deferredFilters.directionId) {
          return false;
        }

        // Stage filtering - using optimized data structure
        if (deferredFilters.stage !== 'all' && p.stage !== deferredFilters.stage) {
          return false;
        }

        // Project master filtering - optimized for ProjectSummary structure
        // Handles both "none" (no project master) and specific project master selection
        if (deferredFilters.projectMaster !== 'all') {
          if (deferredFilters.projectMaster === 'none') {
            if (p.projectMasterId) return false;
          } else {
            if (p.projectMasterId !== deferredFilters.projectMaster) return false;
          }
        }

        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [
    summaryProjects,
    deferredFilters.search,
    deferredFilters.directionId,
    deferredFilters.stage,
    deferredFilters.projectMaster,
    user,
  ]);

  // The whole filtered list is in memory: the page is a slice of it (the exports below keep every match)
  const { page, pageSize, setPage, setPageSize } = useUrlPaging(
    JSON.stringify(deferredFilters),
    _summaryHydrated ? filteredProjects.length : null
  );
  const pageProjects = useMemo(() => paginate(filteredProjects, page, pageSize), [filteredProjects, page, pageSize]);

  // Export functions
  const handleExportCSV = () => {
    try {
      const data = formatProjectDataForExport(filteredProjects);
      exportToCSV(data, 'daos-direction');
      toast({
        title: 'Export réussi',
        description: 'Les données ont été exportées au format CSV.',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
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
        title: 'Export réussi',
        description: 'Les données ont été exportées au format Excel.',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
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
                <CardTitle>Supervision des appels d’offres</CardTitle>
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
    <div className="space-y-6">
      {user?.role == 'ST' && user.projectAccesses && user.projectAccesses.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Retour</span>
            </Button>
            <div className="space-y-1">
              <h1 className="text-3xl md:text-4xl font-bold font-headline">Appels d'Offres</h1>
              <p className="text-lg text-muted-foreground">
                Liste de tous les appels d’offres pour vos directions et divisions.
              </p>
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
            {user?.role !== 'ST' ? (
              <div className="flex items-center gap-4">
                <FolderKanban className="w-8 h-8 text-primary" />
                <div>
                  <CardTitle>
                    Supervision des appels d’offres ({filteredProjects.length})
                    {_summaryLoading && <RefreshCw className="inline-block ml-2 h-4 w-4 animate-spin" />}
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
                  <CardTitle>Appels d’offres de vos Directions et Divisions</CardTitle>
                  <CardDescription>
                    Liste de tous les appels d’offres de vos directions et divisions, triés par date de création.
                  </CardDescription>
                </div>
              </div>
            )}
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
                onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
              />
            </div>
            {user?.role !== 'ST' && (
              <div className="grid gap-2 flex-1">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select
                  value={filters.directionId}
                  onValueChange={value => setFilters(prev => ({ ...prev, directionId: value }))}
                >
                  <SelectTrigger id="direction-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {availableDirections.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2 flex-1">
              <Label htmlFor="stage-filter">Étape</Label>
              <Select value={filters.stage} onValueChange={value => setFilters(prev => ({ ...prev, stage: value }))}>
                <SelectTrigger id="stage-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les étapes</SelectItem>
                  {availableStages.map(s => (
                    <SelectItem key={s} value={s}>
                      {STAGE_DISPLAY_NAMES[s as ProjectStage]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="pm-filter">Projet</Label>
              <Select
                value={filters.projectMaster}
                onValueChange={value => setFilters(prev => ({ ...prev, projectMaster: value }))}
              >
                <SelectTrigger id="pm-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les projets</SelectItem>
                  {availableProjectMasters.map(pm => (
                    <SelectItem key={pm.id} value={pm.id}>
                      {pm.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Export</Label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleExportCSV}>
                  <Download className="h-4 w-4 mr-2" />
                  CSV
                </Button>
                <Button variant="outline" size="sm" onClick={handleExportExcel}>
                  <Download className="h-4 w-4 mr-2" />
                  Excel
                </Button>
              </div>
            </div>
          </div>
          {filteredProjects.length > 0 ? (
            <>
              <Table
                fitScreen
                containerClassName="table-fit-screen rounded-md border"
                scrollLabel="Liste des appels d’offres"
              >
                <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_hsl(var(--border))]">
                  <TableRow>
                    <TableHead>Référence</TableHead>
                    <TableHead>Titre de l'appel d'offres</TableHead>
                    <TableHead className="hidden xl:table-cell">Projet</TableHead>
                    <TableHead>Initiateur</TableHead>
                    <TableHead>Direction / Division</TableHead>
                    <TableHead>Étape Actuelle</TableHead>
                    <TableHead className="min-w-[7.5rem]">Date prévue pour le lancement</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Lots</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Documents</TableHead>
                    <TableHead className="text-right">Budget (MAD)</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Créé le</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageProjects.map((p: ProjectSummary) => (
                    <DaoRow key={p.id} p={p} />
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={pageSize}
                total={filteredProjects.length}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </>
          ) : (
            <div className="text-center py-16 border-2 border-dashed rounded-lg">
              <h3 className="text-xl font-semibold">Aucun Résultat</h3>
              <p className="text-muted-foreground mt-2">Aucun projet ne correspond aux filtres actuels.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

type DaosFilters = { search: string; directionId: string; stage: string; projectMaster: string };

// The API sends projectMasterId: null for a project without a master, which isProjectSummary rejects (on the
// old path one such row puts the whole page in its error state). Here such projects show like any other.
function toProjectSummaries(items: unknown[]): ProjectSummary[] {
  return transformAndValidateProjectSummaryArray(
    items.map(item => {
      const row = item as { projectMasterId?: string | null };
      return row.projectMasterId === null ? { ...row, projectMasterId: undefined } : row;
    })
  );
}

// perf/adr/0002 (PER_VIEW_DATA): the list is filtered, sorted and paged on the server with the rules
// AdminDaosPage applies in the browser (perf/contract/README.md), so only one page of rows is loaded and rendered.
function ServerPagedDaosPage() {
  const { user } = useAuthStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const router = useRouter();
  const { toast } = useToast();

  const [filters, setFilters] = useState<DaosFilters>({
    search: '',
    directionId: 'all',
    stage: 'all',
    projectMaster: 'all',
  });
  const [search, setSearch] = useState(''); // the search the list follows, 300 ms behind the input
  const [result, setResult] = useState<{ items: ProjectSummary[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [facets, setFacets] = useState<{ directionIds: string[]; stages: string[]; projectMasterIds: string[] } | null>(
    null
  );
  const [reload, setReload] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.search), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const query = useMemo(
    () => ({ search, directionId: filters.directionId, stage: filters.stage, projectMaster: filters.projectMaster }),
    [search, filters.directionId, filters.stage, filters.projectMaster]
  );

  // Page and size live in the URL; a new query starts at page 1 in the same render, so it is fetched once
  // (resetting in an effect fetched the old page number first)
  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(JSON.stringify(query), result?.total ?? null);

  useEffect(() => {
    if (!settled) return; // the URL is still catching up with the page (a fetch during a navigation can hang)
    const id = ++requestId.current;
    setLoading(true);
    getProjectsSummaryPage({ ...query, page, pageSize })
      .then(r => {
        if (id !== requestId.current) return; // a newer request superseded this one
        setResult({ items: toProjectSummaries(r.items), total: r.total });
        setError(null);
      })
      .catch(() => {
        if (id === requestId.current) setError('Une erreur inattendue est survenue');
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [query, page, pageSize, settled, reload]);

  useEffect(() => {
    getProjectsSummaryFacets()
      .then(setFacets)
      .catch(() => setFacets({ directionIds: [], stages: [], projectMasterIds: [] }));
  }, []);

  // Same dropdown rules as AdminDaosPage, applied to the values present in the user's whole scope
  const availableDirections = useMemo(() => {
    const used = new Set(facets?.directionIds ?? []);
    return directions.filter(d => d.id !== 'dir-admin' && used.has(d.id));
  }, [facets, directions]);
  const availableStages = useMemo(() => {
    const used = new Set(facets?.stages ?? []);
    return STAGES.filter(stage => used.has(stage));
  }, [facets]);
  const availableProjectMasters = useMemo(() => {
    const used = new Set(facets?.projectMasterIds ?? []);
    return projectMasters.filter(pm => used.has(pm.id));
  }, [facets, projectMasters]);

  const exportRows = async (format: 'csv' | 'excel') => {
    try {
      const all = await getProjectsSummaryPage({ ...query, pageSize: 0 });
      const data = formatProjectDataForExport(toProjectSummaries(all.items));
      if (format === 'csv') exportToCSV(data, 'daos-direction');
      else exportToExcel(data, 'daos-direction');
      toast({
        title: 'Export réussi',
        description:
          format === 'csv'
            ? 'Les données ont été exportées au format CSV.'
            : 'Les données ont été exportées au format Excel.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: "Erreur d'export",
        description:
          format === 'csv'
            ? "Impossible d'exporter les données au format CSV."
            : "Impossible d'exporter les données au format Excel.",
      });
    }
  };

  if (!result && loading) return <AdminDaosPageSkeleton />;

  if (error && !result) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <FolderKanban className="w-8 h-8 text-primary" />
            <div>
              <CardTitle>Supervision des appels d’offres</CardTitle>
              <CardDescription>Une erreur est survenue lors du chargement</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <AdminDaosError error={error} onRetry={() => setReload(n => n + 1)} />
        </CardContent>
      </Card>
    );
  }

  const total = result?.total ?? 0;

  return (
    <div className="space-y-6">
      {user?.role == 'ST' && user.projectAccesses && user.projectAccesses.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Retour</span>
            </Button>
            <div className="space-y-1">
              <h1 className="text-3xl md:text-4xl font-bold font-headline">Appels d'Offres</h1>
              <p className="text-lg text-muted-foreground">
                Liste de tous les appels d’offres pour vos directions et divisions.
              </p>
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
            {user?.role !== 'ST' ? (
              <div className="flex items-center gap-4">
                <FolderKanban className="w-8 h-8 text-primary" />
                <div>
                  <CardTitle>
                    Supervision des appels d’offres ({total})
                    {loading && <RefreshCw className="inline-block ml-2 h-4 w-4 animate-spin" />}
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
                  <CardTitle>Appels d’offres de vos Directions et Divisions</CardTitle>
                  <CardDescription>
                    Liste de tous les appels d’offres de vos directions et divisions, triés par date de création.
                  </CardDescription>
                </div>
              </div>
            )}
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
                onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
              />
            </div>
            {user?.role !== 'ST' && (
              <div className="grid gap-2 flex-1">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select
                  value={filters.directionId}
                  onValueChange={value => setFilters(prev => ({ ...prev, directionId: value }))}
                >
                  <SelectTrigger id="direction-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {availableDirections.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2 flex-1">
              <Label htmlFor="stage-filter">Étape</Label>
              <Select value={filters.stage} onValueChange={value => setFilters(prev => ({ ...prev, stage: value }))}>
                <SelectTrigger id="stage-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les étapes</SelectItem>
                  {availableStages.map(s => (
                    <SelectItem key={s} value={s}>
                      {STAGE_DISPLAY_NAMES[s as ProjectStage]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="pm-filter">Projet</Label>
              <Select
                value={filters.projectMaster}
                onValueChange={value => setFilters(prev => ({ ...prev, projectMaster: value }))}
              >
                <SelectTrigger id="pm-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les projets</SelectItem>
                  {availableProjectMasters.map(pm => (
                    <SelectItem key={pm.id} value={pm.id}>
                      {pm.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Export</Label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => exportRows('csv')}>
                  <Download className="h-4 w-4 mr-2" />
                  CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => exportRows('excel')}>
                  <Download className="h-4 w-4 mr-2" />
                  Excel
                </Button>
              </div>
            </div>
          </div>
          {result && result.items.length > 0 ? (
            <>
              <Table
                fitScreen
                containerClassName="table-fit-screen rounded-md border"
                scrollLabel="Liste des appels d’offres"
              >
                <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_hsl(var(--border))]">
                  <TableRow>
                    <TableHead>Référence</TableHead>
                    <TableHead>Titre de l'appel d'offres</TableHead>
                    <TableHead className="hidden xl:table-cell">Projet</TableHead>
                    <TableHead>Initiateur</TableHead>
                    <TableHead>Direction / Division</TableHead>
                    <TableHead>Étape Actuelle</TableHead>
                    <TableHead className="min-w-[7.5rem]">Date prévue pour le lancement</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Lots</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Documents</TableHead>
                    <TableHead className="text-right">Budget (MAD)</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Créé le</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((p: ProjectSummary) => (
                    <DaoRow key={p.id} p={p} />
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                loading={loading}
              />
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-lg">
              <Filter className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold">Aucun Résultat</h3>
              <p className="text-muted-foreground mt-2">Aucun projet ne correspond aux filtres actuels.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DaosPage() {
  return isFlagOn('PER_VIEW_DATA') ? <ServerPagedDaosPage /> : <AdminDaosPage />;
}

const AuthedDaosPage = withAuth(DaosPage, ['Admin', 'ST', 'SM', 'Consultant']);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function DaosRoute() {
  return (
    <Suspense fallback={<AdminDaosPageSkeleton />}>
      <AuthedDaosPage />
    </Suspense>
  );
}
