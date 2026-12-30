'use client';

import { useFormDraft } from '@/hooks/use-form-draft';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { reviveDate } from '@/lib/form-drafts';
import { Suspense, useState, useMemo, useCallback } from 'react';
import type { ProjectMaster, Priority, Nature, PassationMode } from '@/lib/types';
import { useProjectMasterOptions } from '@/stores/project-master-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import { FormField } from '@/components/ui/form-field';
import { DateField } from '@/components/ui/date-field';
import { categorizeError } from '@/lib/error-handling';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { EMPTY_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { OrgUnit } from '@/components/shared/org-unit';
import { LinkRow, Reference } from '@/components/shared/dao-table-cells';
import { PriorityBadge, YesNoBadge } from '@/components/ui/status-badge';
import { PageHeader } from '@/components/ui/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TransitionLink } from '@/components/shared/transition-link';
import {
  ROW_LINK,
  ROW_LINK_TEXT,
  ROW_TARGET,
  RowChevron,
  RowChevronCell,
  RowChevronHead,
} from '@/components/shared/row-link';
import { LoadingGate } from '@/components/ui/loading-gate';
import { cn } from '@/lib/utils';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Switch } from '@/components/ui/switch';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import {
  ProjectsCadresPageSkeleton,
  ProjectsCadresTableSkeleton,
  TitleCountSkeleton,
} from '@/components/ui/loading-skeletons';
import { formatDateTime, toApiDate, parseApiDate } from '@/lib/formatDateTime';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { getProjectMastersPage } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { useServerPage } from '@/hooks/use-server-page';
import { Pagination } from '@/components/shared/pagination';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { FilterBar, NoResults, ResultCount } from '@/components/shared/list-filters';
import { LoadError } from '@/components/shared/load-error';
import { logger } from '@/lib/logger';
import { PAGE_STACK } from '@/lib/page-frames';

/** Each filter's URL parameter */
const PM_FILTER_PARAMS = {
  search: 'q',
  directionId: 'direction',
  divisionId: 'division',
  priority: 'priorite',
  nature: 'nature',
  passationMode: 'mode',
  ppm: 'ppm',
  launchYear: 'annee',
} as const;
const PM_TEXT_FILTERS = ['search'] as const;

const priorities: Priority[] = ['Faible', 'Moyenne', 'Élevée'];
const natures: Nature[] = ['Fournitures', 'Services', 'Travaux'];
const passationModes: PassationMode[] = ['AO', 'BC'];

/** One « all or a value » select of the project filters */
function ProjectOptionFilter({
  id,
  label,
  value,
  allLabel,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{allLabel}</SelectItem>
          {options.map(o => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ProjectsCadresPage() {
  const { toast } = useToast();
  const { showSuccess } = useErrorHandler();
  const { user: currentUser } = useAuthStore();
  const { projectMasters: allProjectMasters, addProjectMaster, updateProjectMaster } = useProjectMasterOptions();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  // Dialog and form state
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const [editingProject, setEditingProject] = useState<ProjectMaster | null>(null);

  // Form fields (identifier is now dynamically generated)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [directionId, setDirectionId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [priority, setPriority] = useState<Priority>('Moyenne');
  const [expectedLaunchDate, setExpectedLaunchDate] = useState<Date>();
  const [nature, setNature] = useState<Nature>('Services');
  const [passationMode, setPassationMode] = useState<PassationMode>('AO');
  const [isPpm, setIsPpm] = useState(true);

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const operationalDirections = useMemo(() => directions.filter(d => d.id !== 'dir-admin'), [directions]);

  const availableDivisions = useMemo(() => {
    if (!directionId) return [];
    return divisions.filter(d => d.directionId === directionId);
  }, [directionId, divisions]);

  // The filters live in the URL (?q=&direction=&division=&priorite=): back from a project, a refresh or a shared link
  // shows the same list. The list is filtered and paged on the server (the store keeps the full list, which other
  // pages read).
  const {
    values: filters,
    applied,
    appliedKey,
    setFilter,
    setFilters,
    reset: resetFilters,
    activeCount,
    isFiltered,
  } = useUrlFilters({ params: PM_FILTER_PARAMS, text: PM_TEXT_FILTERS });

  const filterDivisions = useMemo(
    () =>
      divisions.filter(
        d => d.id === filters.divisionId || filters.directionId === ANY || d.directionId === filters.directionId
      ),
    [divisions, filters.directionId, filters.divisionId]
  );
  const setDirectionFilter = (value: string) => {
    const division = divisions.find(d => d.id === filters.divisionId);
    const keepDivision = value === ANY || !division || division.directionId === value;
    setFilters(keepDivision ? { directionId: value } : { directionId: value, divisionId: ANY });
  };

  // PPM planning is annual: the years of the projects the user can see (the store holds the full list), plus the
  // one the URL asks for, so the control always shows what the list is filtered by
  const launchYears = useMemo(() => {
    const years = new Set(
      allProjectMasters.map(pm => (pm.expectedLaunchDate ? String(new Date(pm.expectedLaunchDate).getFullYear()) : ''))
    );
    if (filters.launchYear !== ANY) years.add(filters.launchYear);
    return [...years].filter(y => y && y !== 'NaN').sort();
  }, [allProjectMasters, filters.launchYear]);

  const [total, setTotal] = useState<number | null>(null);
  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(appliedKey, total);
  const fetchPage = useCallback(
    () =>
      getProjectMastersPage({
        search: applied.search,
        directionId: applied.directionId,
        divisionId: applied.divisionId,
        priority: applied.priority,
        nature: applied.nature,
        passationMode: applied.passationMode,
        ppm: applied.ppm,
        launchYear: applied.launchYear,
        page,
        pageSize,
      }),
    [applied, page, pageSize]
  );
  const { result, loading: pageLoading, error: pageError, reload } = useServerPage(fetchPage, settled);
  const pageProjectMasters = result?.items ?? [];
  // the total of the last page loaded, which pulls an out-of-range page back (useUrlPaging)
  if (total !== (result?.total ?? null)) setTotal(result?.total ?? null);

  const handleDirectionChange = (newDirectionId: string) => {
    setDirectionId(newDirectionId);
    setDivisionId('');
  };

  const resetForm = () => {
    // Note: identifier is now dynamically generated, so we don't need to reset it
    setTitle('');
    setDescription('');
    setDirectionId('');
    setDivisionId('');
    setPriority('Moyenne');
    setExpectedLaunchDate(undefined);
    setNature('Services');
    setPassationMode('AO');
    setIsPpm(true);
    setEditingProject(null);
  };

  const openDialog = (project: ProjectMaster | null) => {
    if (project) {
      setEditingProject(project);
      // Note: We don't set the identifier as it's not editable
      setTitle(project.title);
      setDescription(project.description);
      setDirectionId(project.directionId);
      setDivisionId(project.divisionId);
      setPriority(project.priority);
      setExpectedLaunchDate(parseApiDate(project.expectedLaunchDate) ?? undefined);
      setNature(project.nature);
      setPassationMode(project.passationMode);
      setIsPpm(project.isPpm);
    } else {
      resetForm();
      if (currentUser?.role === 'ST' && currentUser.directionId) {
        setDirectionId(currentUser.directionId);
        setDivisionId(currentUser.divisionId || '');
      }
    }
    setIsDialogOpen(true);
  };

  const generateProjectIdentifier = (directionAbbr: string, divisionAbbr: string) => {
    // Generate a unique identifier based on direction, division, and timestamp
    const timestamp = Date.now().toString().slice(-6); // Last 6 digits of timestamp
    return `${directionAbbr}-${divisionAbbr}-${timestamp}`;
  };

  // Errors of the dialog keyed by field id, shown after a first attempt (the Save button used to be greyed out
  // without saying what was missing)
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const formErrors: Record<string, string> = {};
  if (!title.trim()) formErrors['pm-title'] = 'Saisissez le titre du projet.';
  else if (title.trim().length > 200) formErrors['pm-title'] = 'Le titre ne peut pas dépasser 200 caractères.';
  if (!directionId) formErrors['pm-direction'] = 'Choisissez la direction.';
  if (!divisionId) formErrors['pm-division'] = 'Choisissez la division.';
  if (!expectedLaunchDate) formErrors['pm-launch-date'] = 'Saisissez la date prévue pour le lancement (jj/mm/aaaa).';
  const visibleErrors = showErrors ? formErrors : {};

  const handleSave = async () => {
    // a double click used to create the project twice
    if (saving) return;
    if (Object.keys(formErrors).length > 0) {
      setShowErrors(true);
      const first = Object.keys(formErrors)[0];
      requestAnimationFrame(() => document.getElementById(first)?.focus());
      return;
    }

    // Get abbreviations for direction and division
    const directionAbbr = directionMap.get(directionId) || 'DIR';
    const divisionAbbr = divisionMap.get(divisionId) || 'DIV';

    const projectData: Omit<ProjectMaster, 'id' | 'createdAt' | 'updatedAt'> = {
      // a new project gets its identifier here; an edited one keeps its own (the server never changes it)
      identifier: editingProject?.identifier ?? generateProjectIdentifier(directionAbbr, divisionAbbr),
      title: title.trim(),
      description: description.trim(),
      directionId,
      divisionId,
      priority,
      expectedLaunchDate: toApiDate(expectedLaunchDate) ?? expectedLaunchDate,
      nature,
      passationMode,
      isPpm,
    } as Omit<ProjectMaster, 'id' | 'createdAt' | 'updatedAt'>;

    setSaving(true);
    try {
      if (editingProject) {
        await updateProjectMaster(editingProject.id, projectData);
        reload();
        showSuccess('Projet mis à jour', `« ${projectData.title} » a été enregistré.`);
      } else {
        await addProjectMaster(projectData);
        reload();
        showSuccess('Projet créé', `« ${projectData.title} » a été créé.`);
      }
      // Only on success: on an error the dialog stays open with what the user typed
      projectDraft.clear();
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      logger.error('Failed to save project:', error);
      if (isRedirectError(error)) return;
      toast({
        variant: 'destructive',
        title: editingProject ? 'Mise à jour impossible' : 'Création impossible',
        description: categorizeError(error).userMessage,
      });
    } finally {
      setSaving(false);
    }
  };

  // Local draft of the dialog, per project being edited (or for a new one), while the dialog is open
  const projectDraft = useFormDraft({
    formId: editingProject ? `project-edit:${editingProject.id}` : 'project-new',
    value: { title, description, directionId, divisionId, priority, expectedLaunchDate, nature, passationMode, isPpm },
    enabled: isDialogOpen,
  });
  const restoreProjectDraft = (d: NonNullable<typeof projectDraft.pending>['value']) => {
    setTitle(d.title ?? '');
    setDescription(d.description ?? '');
    setDirectionId(d.directionId ?? '');
    setDivisionId(d.divisionId ?? '');
    if (d.priority) setPriority(d.priority);
    setExpectedLaunchDate(reviveDate(d.expectedLaunchDate));
    if (d.nature) setNature(d.nature);
    if (d.passationMode) setPassationMode(d.passationMode);
    if (typeof d.isPpm === 'boolean') setIsPpm(d.isPpm);
  };

  const canCreateProject =
    currentUser?.role === 'ST' && currentUser.projectAccesses && currentUser.projectAccesses.length > 0;

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Projets"
        titleAddon={
          // Until the first page answers the count is unknown: hold its place rather than show "(0)"
          total === null ? (
            <TitleCountSkeleton />
          ) : (
            <span className="text-2xl font-normal text-muted-foreground md:text-3xl">{total}</span>
          )
        }
        description="Un projet regroupe plusieurs appels d’offres sous une même entité thématique ou budgétaire."
        actions={
          canCreateProject ? (
            <Dialog
              open={isDialogOpen}
              onOpenChange={open => {
                if (!open) resetForm();
                setIsDialogOpen(open);
              }}
            >
              <DialogTrigger asChild>
                <Button onClick={() => openDialog(null)}>
                  <PlusCircle className="h-4 w-4" /> Créer un projet
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>{editingProject ? 'Modifier un projet' : 'Créer un projet'}</DialogTitle>
                  <DialogDescription>
                    Remplissez les détails ci-dessous. Les champs marqués d’un * sont obligatoires.
                  </DialogDescription>
                </DialogHeader>
                <DraftRestoreBanner draft={projectDraft} onRestore={restoreProjectDraft} />
                <form
                  id="project-master-form"
                  noValidate
                  aria-busy={saving}
                  onSubmit={e => {
                    e.preventDefault();
                    void handleSave();
                  }}
                >
                  <fieldset disabled={saving} className="grid min-w-0 gap-4 py-4">
                    {editingProject && (
                      <FormField
                        id="identifier"
                        label="Identifiant"
                        hint="Généré automatiquement, il ne peut pas être modifié."
                        className="md:w-1/2"
                      >
                        <Input value={editingProject.identifier} readOnly />
                      </FormField>
                    )}
                    <FormField id="pm-title" label="Titre" required error={visibleErrors['pm-title']}>
                      <Input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} />
                    </FormField>
                    <FormField id="pm-description" label="Description">
                      <Textarea value={description} onChange={e => setDescription(e.target.value)} />
                    </FormField>
                    <div className="grid gap-4 md:grid-cols-2">
                      <FormField id="pm-direction" label="Direction" required error={visibleErrors['pm-direction']}>
                        {control => (
                          <Select value={directionId} onValueChange={handleDirectionChange} disabled={saving}>
                            <SelectTrigger {...control}>
                              <SelectValue placeholder="Sélectionner une direction…" />
                            </SelectTrigger>
                            <SelectContent>
                              {operationalDirections.map(d => (
                                <SelectItem key={d.id} value={d.id}>
                                  {d.abbreviation}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </FormField>
                      <FormField
                        id="pm-division"
                        label="Division"
                        hint={directionId ? undefined : 'Choisissez d’abord la direction.'}
                        required
                        error={visibleErrors['pm-division']}
                      >
                        {control => (
                          <Select value={divisionId} onValueChange={setDivisionId} disabled={!directionId || saving}>
                            <SelectTrigger {...control}>
                              <SelectValue placeholder="Sélectionner une division…" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableDivisions.map(d => (
                                <SelectItem key={d.id} value={d.id}>
                                  {d.abbreviation}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </FormField>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <FormField id="pm-priority" label="Priorité">
                        {control => (
                          <Select value={priority} onValueChange={v => setPriority(v as Priority)} disabled={saving}>
                            <SelectTrigger {...control}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {priorities.map(p => (
                                <SelectItem key={p} value={p}>
                                  {p}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </FormField>
                      <FormField
                        id="pm-launch-date"
                        label="Date prévue pour le lancement"
                        required
                        error={visibleErrors['pm-launch-date']}
                      >
                        <DateField value={expectedLaunchDate} onChange={setExpectedLaunchDate} />
                      </FormField>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <FormField id="pm-nature" label="Nature des travaux">
                        {control => (
                          <Select value={nature} onValueChange={v => setNature(v as Nature)} disabled={saving}>
                            <SelectTrigger {...control}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {natures.map(p => (
                                <SelectItem key={p} value={p}>
                                  {p}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </FormField>
                      <FormField id="pm-passation" label="Mode de passation">
                        {control => (
                          <Select
                            value={passationMode}
                            onValueChange={v => setPassationMode(v as PassationMode)}
                            disabled={saving}
                          >
                            <SelectTrigger {...control}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {passationModes.map(p => (
                                <SelectItem key={p} value={p}>
                                  {p === 'AO' ? 'AO – Appel d’offres' : 'BC – Bon de commande'}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </FormField>
                    </div>
                    <div className="flex min-h-11 items-center gap-3">
                      <Switch id="ppm-switch" checked={isPpm} onCheckedChange={setIsPpm} />
                      <Label htmlFor="ppm-switch">Projet inscrit au PPM (programme prévisionnel des marchés)</Label>
                    </div>
                  </fieldset>
                </form>
                <DialogFooter className="items-center gap-2">
                  <div className="mr-auto">
                    <DraftSavedStatus savedAt={projectDraft.savedAt} />
                  </div>
                  <Button
                    variant="outline"
                    disabled={saving}
                    onClick={() => {
                      // Cancelling on purpose drops the draft; Escape or a click outside keeps it
                      projectDraft.clear();
                      setIsDialogOpen(false);
                      resetForm();
                    }}
                  >
                    Annuler
                  </Button>
                  <Button type="submit" form="project-master-form" loading={saving}>
                    {editingProject ? 'Enregistrer les modifications' : 'Créer le projet'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : undefined
        }
      />
      <Card>
        <CardContent>
          <FilterBar
            label="Filtrer les projets"
            activeCount={activeCount}
            onReset={resetFilters}
            collapseOnPhone
            count={isFiltered && <ResultCount total={total} loading={pageLoading} />}
          >
            <div className="grid gap-2">
              <Label htmlFor="search-filter">Recherche</Label>
              <Input
                id="search-filter"
                type="search"
                placeholder="Titre, identifiant, description…"
                value={filters.search}
                onChange={e => setFilter('search', e.target.value)}
              />
            </div>
            {(currentUser?.role === 'Admin' || currentUser?.role === 'Consultant') && (
              <div className="grid gap-2">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select value={filters.directionId} onValueChange={setDirectionFilter}>
                  <SelectTrigger id="direction-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {operationalDirections.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {/* there from the start: a field added when the divisions arrive would move the others */}
            {(divisions.length === 0 || filterDivisions.length > 1 || filters.divisionId !== ANY) && (
              <div className="grid gap-2">
                <Label htmlFor="division-filter">Division</Label>
                <Select value={filters.divisionId} onValueChange={value => setFilter('divisionId', value)}>
                  <SelectTrigger id="division-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les divisions</SelectItem>
                    {filterDivisions.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.abbreviation || d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="priority-filter">Priorité</Label>
              <Select value={filters.priority} onValueChange={value => setFilter('priority', value)}>
                <SelectTrigger id="priority-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les priorités</SelectItem>
                  {priorities.map(p => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <ProjectOptionFilter
              id="nature-filter"
              label="Nature"
              value={filters.nature}
              allLabel="Toutes les natures"
              options={natures.map(n => ({ value: n, label: n }))}
              onChange={value => setFilter('nature', value)}
            />
            <ProjectOptionFilter
              id="mode-filter"
              label="Mode de passation"
              value={filters.passationMode}
              allLabel="Tous les modes"
              options={passationModes.map(m => ({
                value: m,
                label: m === 'AO' ? 'AO – Appel d’offres' : 'BC – Bon de commande',
              }))}
              onChange={value => setFilter('passationMode', value)}
            />
            <ProjectOptionFilter
              id="ppm-filter"
              label="Inscrit au PPM"
              value={filters.ppm}
              allLabel="Tous"
              options={[
                { value: 'yes', label: 'Oui' },
                { value: 'no', label: 'Non' },
              ]}
              onChange={value => setFilter('ppm', value)}
            />
            <ProjectOptionFilter
              id="year-filter"
              label="Année de lancement"
              value={filters.launchYear}
              allLabel="Toutes les années"
              options={launchYears.map(y => ({ value: y, label: y }))}
              onChange={value => setFilter('launchYear', value)}
            />
          </FilterBar>
          {pageError ? (
            <div className="mb-4">
              <LoadError title="La liste des projets n’a pas pu être chargée" onRetry={reload} />
            </div>
          ) : null}
          {result === null ? (
            <ProjectsCadresTableSkeleton />
          ) : pageProjectMasters.length > 0 ? (
            <>
              {/* Phones: one card per project instead of a nine-column table in a small scrolling box */}
              <ul aria-label="Liste des projets" className="space-y-3 md:hidden" aria-busy={pageLoading}>
                {pageProjectMasters.map((project: ProjectMaster) => (
                  <li key={project.id} className={cn(ROW_TARGET, 'space-y-2 rounded-md border p-4 text-sm')}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Reference value={project.identifier} className="text-muted-foreground" />
                      <span className="flex items-center gap-2">
                        <PriorityBadge priority={project.priority} />
                        <RowChevron />
                      </span>
                    </div>
                    <TransitionLink href={`/projects-cadres/${project.id}`} className={ROW_LINK}>
                      <span className={ROW_LINK_TEXT}>{project.title}</span>
                    </TransitionLink>
                    <p className="text-muted-foreground">
                      <OrgUnit
                        direction={directionMap.get(project.directionId) || '—'}
                        division={divisionMap.get(project.divisionId) || '—'}
                      />
                      {project.expectedLaunchDate &&
                        ` · Lancement prévu le ${formatDateTime(project.expectedLaunchDate, 'dd/MM/yyyy', false)}`}
                    </p>
                    <p className="text-muted-foreground">
                      {[project.nature, project.passationMode, project.isPpm ? 'Inscrit au PPM' : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </li>
                ))}
              </ul>
              <Table
                fitScreen
                busy={pageLoading}
                containerClassName="table-fit-screen hidden rounded-md border md:block"
                scrollLabel="Liste des projets"
              >
                <TableHeader className="sticky top-0 z-20 bg-card border-b">
                  <TableRow>
                    {/* Left-aligned like every DAO table: badges and dates used to be centred here only */}
                    <TableHead>Identifiant</TableHead>
                    <TableHead>Titre</TableHead>
                    <TableHead className="whitespace-nowrap">Direction / Division</TableHead>
                    <TableHead>Priorité</TableHead>
                    <TableHead className="whitespace-nowrap">Lancement prévu</TableHead>
                    <TableHead className="hidden xl:table-cell">Nature des travaux</TableHead>
                    <TableHead className="hidden xl:table-cell">Mode de passation</TableHead>
                    <TableHead className="whitespace-nowrap">Inscrit au PPM</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Créé le</TableHead>
                    <RowChevronHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageProjectMasters.map((project: ProjectMaster) => (
                    // The whole row opens the project, like the DAO lists; the title stays the link
                    <LinkRow key={project.id} href={`/projects-cadres/${project.id}`}>
                      <TableCell className="min-w-28 max-w-48 text-muted-foreground">
                        <Reference value={project.identifier} />
                      </TableCell>
                      <TableCell className="min-w-56 max-w-md font-medium">
                        <TransitionLink
                          href={`/projects-cadres/${project.id}`}
                          className="line-clamp-2 underline-offset-4 hover:underline"
                          title={project.title}
                        >
                          {project.title}
                        </TransitionLink>
                      </TableCell>
                      <TableCell>
                        <OrgUnit
                          direction={directionMap.get(project.directionId) || '—'}
                          division={divisionMap.get(project.divisionId) || '—'}
                        />
                      </TableCell>
                      <TableCell>
                        {project.priority ? <PriorityBadge priority={project.priority} /> : EMPTY_CELL}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {project.expectedLaunchDate
                          ? formatDateTime(project.expectedLaunchDate, 'dd/MM/yyyy', false)
                          : EMPTY_CELL}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell">{project.nature || EMPTY_CELL}</TableCell>
                      <TableCell className="hidden xl:table-cell">{project.passationMode || EMPTY_CELL}</TableCell>
                      <TableCell>
                        <YesNoBadge value={!!project.isPpm} />
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground 2xl:table-cell">
                        {project.createdAt ? formatDateTime(project.createdAt, 'dd/MM/yyyy') : EMPTY_CELL}
                      </TableCell>
                      <RowChevronCell />
                    </LinkRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={pageSize}
                total={total ?? 0}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                loading={pageLoading}
              />
            </>
          ) : (
            <NoResults
              filtered={isFiltered}
              onReset={resetFilters}
              emptyTitle="Aucun projet"
              emptyDescription="Les projets apparaîtront ici une fois créés."
              noMatchDescription="Aucun projet ne correspond à ces filtres. Modifiez-les ou réinitialisez-les."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const AuthedProjectsCadresPage = withAuth(ProjectsCadresPage, ['Admin', 'ST', 'Consultant']);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function ProjectsCadresRoute() {
  return (
    <Suspense fallback={<ProjectsCadresPageSkeleton />}>
      <LoadingGate skeleton={<ProjectsCadresPageSkeleton />}>
        <AuthedProjectsCadresPage />
      </LoadingGate>
    </Suspense>
  );
}
