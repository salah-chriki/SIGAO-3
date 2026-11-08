'use client';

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
import { Suspense, memo, useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { STAGES, stageVariantMap, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { useDirectionStore } from '@/stores/direction-store';
import { withAuth } from '@/hooks/withAuth';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { DaosPageSkeleton } from '@/components/ui/loading-skeletons';
import { exportToCSV, exportToExcel, formatProjectDataForExport } from '@/lib/export-utils';
import { formatDateTime } from '@/lib/formatDateTime';
import { getProjectsSummaryPage, getProjectsSummaryFacets } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { Pagination } from '@/components/shared/pagination';
import { transformAndValidateProjectSummaryArray } from '@/models/project';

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

// Options mounted per batch while the project list opens (see ProjectFilter)
const PROJECT_OPTIONS_BATCH = 200;

/**
 * The "Projet" filter. Admin has one option per project master with a DAO (2,658 on the perf data), and Radix
 * Select renders its items even while closed, so each of the page's re-renders (every keystroke, every other
 * filter) reconciled them all: ~1 s of long tasks per visit and INP over 200 ms (SIGAO-API perf/round-2, D1).
 * - Closed, only "all" and the current choice are rendered, which is what the trigger needs for its label.
 *   Memoised, so the page's other re-renders skip it.
 * - Opening mounted every option in one task (~400 ms INP for Admin). The list now opens with its first batch
 *   (plus the current choice, which Radix scrolls to) and the rest is added one batch per frame, so the list paints
 *   at once and no single task blocks input for long. Same control, same options, same order once complete.
 */
const ProjectFilter = memo(function ProjectFilter({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { id: string; title: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(PROJECT_OPTIONS_BATCH);
  useEffect(() => {
    if (!open) {
      setCount(PROJECT_OPTIONS_BATCH);
      return;
    }
    if (count >= options.length) return;
    const frame = requestAnimationFrame(() => setCount(c => c + PROJECT_OPTIONS_BATCH));
    return () => cancelAnimationFrame(frame);
  }, [open, count, options.length]);
  const shown = open ? options.filter((pm, i) => i < count || pm.id === value) : options.filter(pm => pm.id === value);
  return (
    <Select value={value} onValueChange={onChange} open={open} onOpenChange={setOpen}>
      <SelectTrigger id="pm-filter">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Tous les projets</SelectItem>
        {shown.map(pm => (
          <SelectItem key={pm.id} value={pm.id}>
            {pm.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
});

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

type DaosFilters = { search: string; directionId: string; stage: string; projectMaster: string };

// The API sends projectMasterId: null for a project without a master, which isProjectSummary rejects; such
// projects show like any other.
function toProjectSummaries(items: unknown[]): ProjectSummary[] {
  return transformAndValidateProjectSummaryArray(
    items.map(item => {
      const row = item as { projectMasterId?: string | null };
      return row.projectMasterId === null ? { ...row, projectMasterId: undefined } : row;
    })
  );
}

// perf/adr/0002 step 1: the list is filtered, sorted and paged on the server (rules in perf/contract/README.md),
// so only one page of rows is loaded and rendered.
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
  const setProjectMaster = useCallback((value: string) => setFilters(prev => ({ ...prev, projectMaster: value })), []);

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

  if (!result && loading) return <DaosPageSkeleton />;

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
              <ProjectFilter
                value={filters.projectMaster}
                options={availableProjectMasters}
                onChange={setProjectMaster}
              />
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

const AuthedDaosPage = withAuth(ServerPagedDaosPage, ['Admin', 'ST', 'SM', 'Consultant']);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function DaosRoute() {
  return (
    <Suspense fallback={<DaosPageSkeleton />}>
      <AuthedDaosPage />
    </Suspense>
  );
}
