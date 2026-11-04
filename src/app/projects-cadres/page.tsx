'use client';

import { useFormDraft } from '@/hooks/use-form-draft';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { reviveDate } from '@/lib/form-drafts';
import { Suspense, useState, useMemo, useEffect, useCallback } from 'react';
import type { ProjectMaster, Priority, Nature, PassationMode } from '@/lib/types';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle, CalendarIcon, Library } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { TransitionLink } from '@/components/shared/transition-link';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Switch } from '@/components/ui/switch';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { FilterSkeleton } from '@/components/ui/loading-skeletons/filter-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime, toApiDate, parseApiDate } from '@/lib/formatDateTime';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { getProjectMastersPage } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { useServerPage } from '@/hooks/use-server-page';
import { Pagination } from '@/components/shared/pagination';

const priorities: Priority[] = ['Faible', 'Moyenne', 'Élevée'];
const natures: Nature[] = ['Fournitures', 'Services', 'Travaux'];
const passationModes: PassationMode[] = ['AO', 'BC'];

// Loading skeleton component for the table that matches the actual table structure
function ProjectsCadresTableSkeleton() {
  const tableRows = 5;

  return (
    <Table role="status" aria-busy="true" aria-label="Chargement des données des projets">
      <TableHeader className="bg-muted sticky top-0">
        <TableRow>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-16 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-20 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-24 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-16 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-24 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-20 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-20 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-16 rounded-full mx-auto" />
          </TableHead>
          <TableHead className="text-center">
            <Skeleton className="h-4 w-16 rounded-full mx-auto" />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: tableRows }).map((_, rowIndex) => (
          <TableRow key={rowIndex} className="hover:bg-muted/50">
            <TableCell className="text-center">
              <Skeleton className="h-4 w-16 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-4 w-24 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-4 w-20 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-6 w-16 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-4 w-20 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-4 w-16 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-4 w-16 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-6 w-12 rounded-full mx-auto" />
            </TableCell>
            <TableCell className="text-center">
              <Skeleton className="h-4 w-16 rounded-full mx-auto" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// Combined loading skeleton for the entire page
function ProjectsCadresPageSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Library className="w-8 h-8 text-primary" />
            <div>
              <CardTitle>Liste des projets</CardTitle>
              <CardDescription>Chargement des données...</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterSkeleton filters={3} />
          <div className="rounded-md border">
            <ProjectsCadresTableSkeleton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ProjectsCadresPage() {
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const router = useRouter();
  const { user: currentUser } = useAuthStore();
  const { projectMasters, addProjectMaster, updateProjectMaster, deleteProjectMaster } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  // Dialog and form state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectMaster | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectMaster | null>(null);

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

  const [filters, setFilters] = useState({ search: '', direction: 'all', priority: 'all' });

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const operationalDirections = useMemo(() => directions.filter(d => d.id !== 'dir-admin'), [directions]);

  const availableDivisions = useMemo(() => {
    if (!directionId) return [];
    return divisions.filter(d => d.directionId === directionId);
  }, [directionId, divisions]);

  // const projectMastersForUser = useMemo(() => {
  //     if (!currentUser) return [];
  //     if (currentUser.role === 'Admin') {
  //         return projectMasters;
  //     }
  //     return projectMasters.filter(pm => pm.directionId === currentUser.directionId);
  // }, [projectMasters, currentUser]);

  // The list is filtered and paged on the server (the store keeps the full list, which other pages read)
  const [search, setSearch] = useState(''); // the search the list follows, 300 ms behind the input
  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.search), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const [total, setTotal] = useState<number | null>(null);
  const filterKey = JSON.stringify([search, filters.direction, filters.priority]);
  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(filterKey, total);
  const fetchPage = useCallback(
    () =>
      getProjectMastersPage({
        search,
        directionId: filters.direction,
        priority: filters.priority,
        page,
        pageSize,
      }),
    [search, filters.direction, filters.priority, page, pageSize]
  );
  const { result, loading: pageLoading, reload } = useServerPage(fetchPage, settled);
  const pageProjectMasters = result?.items ?? [];
  useEffect(() => setTotal(result?.total ?? null), [result]);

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

  const handleSave = async () => {
    if (!title || !directionId || !divisionId || !expectedLaunchDate) {
      const errorDetails = handleApiError(
        new Error('Veuillez remplir tous les champs obligatoires.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      return;
    }

    // Get abbreviations for direction and division
    const directionAbbr = directionMap.get(directionId) || 'DIR';
    const divisionAbbr = divisionMap.get(divisionId) || 'DIV';

    // Always generate a new identifier
    const projectIdentifier = generateProjectIdentifier(directionAbbr, divisionAbbr);

    const projectData: Omit<ProjectMaster, 'id' | 'createdAt' | 'updatedAt'> = {
      identifier: projectIdentifier,
      title,
      description,
      directionId,
      divisionId,
      priority,
      expectedLaunchDate: toApiDate(expectedLaunchDate) ?? expectedLaunchDate,
      nature,
      passationMode,
      isPpm,
    };

    try {
      if (editingProject) {
        await updateProjectMaster(editingProject.id, projectData);
        reload();
        showSuccess('Succès', 'Projet mis à jour.');
      } else {
        await addProjectMaster(projectData);
        reload();
        showSuccess('Succès', 'Projet créé avec succès.');
      }
      // Only on success: on an error the dialog stays open with what the user typed
      projectDraft.clear();
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error('Failed to save project:', error);
      if (isRedirectError(error)) return;
      const errorDetails = handleApiError(error, editingProject ? 'mise à jour projet' : 'création projet');
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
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

  const handleDeleteConfirm = async () => {
    if (!deletingProject) return;

    try {
      await deleteProjectMaster(deletingProject.id);
      reload();
      showSuccess('Supprimé', 'Le projet a été supprimé.');
    } catch (error) {
      console.error('Error deleting project:', error);
      const errorDetails = handleApiError(error, 'suppression projet');
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
    } finally {
      setDeletingProject(null);
    }
  };

  // Same tones as StatusBadge everywhere (4.5:1 or more); the previous tints dropped to about 4:1
  const priorityTone: Record<Priority, StatusTone> = {
    Élevée: 'danger',
    Moyenne: 'info',
    Faible: 'neutral',
  };

  const canCreateProject =
    currentUser?.role === 'ST' && currentUser.projectAccesses && currentUser.projectAccesses.length > 0;

  // At the beginning of the component, add a loading state
  const [isLoading, setIsLoading] = useState(false);

  if (isLoading) {
    return <ProjectsCadresPageSkeleton />;
  }

  return (
    <div>
      <Card>
        <CardHeader>
          <div className="flex justify-between">
            <div className="flex items-center gap-4">
              <Library className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>Liste des projets ({total ?? pageProjectMasters.length})</CardTitle>
                <CardDescription>
                  Ces projets servent à regrouper plusieurs appels d'offres sous une même entité thématique ou
                  budgétaire.
                </CardDescription>
              </div>
            </div>
            {canCreateProject && (
              <Dialog
                open={isDialogOpen}
                onOpenChange={open => {
                  if (!open) resetForm();
                  setIsDialogOpen(open);
                }}
              >
                <DialogTrigger asChild>
                  <Button onClick={() => openDialog(null)}>
                    <PlusCircle className="mr-2 h-4 w-4" /> Créer un projet
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>{editingProject ? 'Modifier' : 'Créer'} un Projet</DialogTitle>
                    <DialogDescription>Remplissez les détails ci-dessous.</DialogDescription>
                  </DialogHeader>
                  <DraftRestoreBanner draft={projectDraft} onRestore={restoreProjectDraft} />
                  <div className="grid gap-4 py-4">
                    {/* Identifier is auto-generated and not editable */}
                    {editingProject && (
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="identifier">Identifiant</Label>
                          <Input id="identifier" value={editingProject.identifier} readOnly />
                          <p className="text-sm text-muted-foreground">
                            L'identifiant est généré automatiquement et ne peut pas être modifié.
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-1">
                      <div className="space-y-2">
                        <Label htmlFor="title">Titre *</Label>
                        <Input id="title" value={title} onChange={e => setTitle(e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea id="description" value={description} onChange={e => setDescription(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="direction">Direction *</Label>
                        <Select value={directionId} onValueChange={handleDirectionChange}>
                          <SelectTrigger>
                            <SelectValue placeholder="Sélectionner..." />
                          </SelectTrigger>
                          <SelectContent>
                            {operationalDirections.map(d => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.abbreviation}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="division">Division *</Label>
                        <Select value={divisionId} onValueChange={setDivisionId} disabled={!directionId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Sélectionner..." />
                          </SelectTrigger>
                          <SelectContent>
                            {availableDivisions.map(d => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.abbreviation}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="priority">Priorité</Label>
                        <Select value={priority} onValueChange={v => setPriority(v as Priority)}>
                          <SelectTrigger>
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
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="start-date">Date prévue pour le lancement *</Label>
                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                'w-full justify-start text-left font-normal',
                                !expectedLaunchDate && 'text-muted-foreground'
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {expectedLaunchDate ? (
                                formatDateTime(expectedLaunchDate, 'd MMMM yyyy')
                              ) : (
                                <span>Choisir une date</span>
                              )}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={expectedLaunchDate}
                              onSelect={date => {
                                if (date) {
                                  setExpectedLaunchDate(date);
                                }
                                setIsDatePickerOpen(false);
                              }}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="nature">Nature des travaux</Label>
                        <Select value={nature} onValueChange={v => setNature(v as Nature)}>
                          <SelectTrigger>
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
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="passationMode">Mode passation</Label>
                        <Select value={passationMode} onValueChange={v => setPassationMode(v as PassationMode)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {passationModes.map(p => (
                              <SelectItem key={p} value={p}>
                                {p}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch id="ppm-switch" checked={isPpm} onCheckedChange={setIsPpm} />
                      <Label htmlFor="ppm-switch">Projet PPM</Label>
                    </div>
                  </div>
                  <DialogFooter className="items-center gap-2">
                    <div className="mr-auto">
                      <DraftSavedStatus savedAt={projectDraft.savedAt} />
                    </div>
                    <DialogClose asChild>
                      <Button
                        variant="outline"
                        onClick={() => {
                          // Cancelling on purpose drops the draft; Escape or a click outside keeps it
                          projectDraft.clear();
                          setIsDialogOpen(false);
                        }}
                      >
                        Annuler
                      </Button>
                    </DialogClose>
                    <Button
                      onClick={handleSave}
                      disabled={!title || !directionId || !divisionId || !expectedLaunchDate}
                    >
                      Sauvegarder
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
            <div className="grid gap-2 flex-1">
              <Label htmlFor="search-filter">Recherche</Label>
              <Input
                id="search-filter"
                placeholder="Titre, identifiant..."
                value={filters.search}
                onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
              />
            </div>
            {(currentUser?.role === 'Admin' || currentUser?.role === 'Consultant') && (
              <div className="grid gap-2 flex-1">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select
                  value={filters.direction}
                  onValueChange={value => setFilters(prev => ({ ...prev, direction: value }))}
                >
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
            <div className="grid gap-2 flex-1">
              <Label htmlFor="priority-filter">Priorité</Label>
              <Select
                value={filters.priority}
                onValueChange={value => setFilters(prev => ({ ...prev, priority: value as Priority | 'all' }))}
              >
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
          </div>
          {result === null ? (
            <ProjectsCadresTableSkeleton />
          ) : pageProjectMasters.length > 0 ? (
            <>
              <Table
                fitScreen
                containerClassName={cn(
                  'table-fit-screen rounded-md border',
                  pageLoading && 'opacity-60 transition-opacity'
                )}
                scrollLabel="Liste des projets"
              >
                <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_hsl(var(--border))]">
                  <TableRow>
                    <TableHead>Identifiant</TableHead>
                    <TableHead>Titre</TableHead>
                    <TableHead>Direction / Division</TableHead>
                    <TableHead className="text-center">Priorité</TableHead>
                    <TableHead className="text-center">Date prévue pour le lancement</TableHead>
                    <TableHead className="hidden xl:table-cell">Nature des travaux</TableHead>
                    <TableHead className="hidden text-center xl:table-cell">Mode passation</TableHead>
                    <TableHead className="text-center">Projet PPM</TableHead>
                    <TableHead className="hidden text-center 2xl:table-cell">Créé le</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageProjectMasters.map((project: ProjectMaster) => (
                    <TableRow key={project.id}>
                      <TableCell className="min-w-[9rem] max-w-[15rem] font-mono">{project.identifier}</TableCell>
                      <TableCell className="min-w-[16rem] font-medium">
                        <TransitionLink
                          href={`/projects-cadres/${project.id}`}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {project.title}
                        </TransitionLink>
                      </TableCell>
                      <TableCell className="min-w-[10rem]">
                        {directionMap.get(project.directionId) || project.directionId} &gt;{' '}
                        {divisionMap.get(project.divisionId) || project.divisionId}
                      </TableCell>
                      <TableCell className="text-center">
                        <StatusBadge tone={priorityTone[project.priority as Priority] ?? 'neutral'} icon={null}>
                          {project.priority}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-center">
                        {project.expectedLaunchDate
                          ? formatDateTime(project.expectedLaunchDate, 'dd/MM/yyyy', false)
                          : ''}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell">{project.nature}</TableCell>
                      <TableCell className="hidden text-center xl:table-cell">{project.passationMode}</TableCell>
                      <TableCell className="text-center">
                        <StatusBadge tone={project.isPpm ? 'success' : 'neutral'} icon={null}>
                          {project.isPpm ? 'Oui' : 'Non'}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-center 2xl:table-cell">
                        {project.createdAt ? formatDateTime(project.createdAt, 'dd/MM/yyyy') : ''}
                      </TableCell>
                    </TableRow>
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

const AuthedProjectsCadresPage = withAuth(ProjectsCadresPage, ['Admin', 'ST', 'Consultant']);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function ProjectsCadresRoute() {
  return (
    <Suspense fallback={<ProjectsCadresPageSkeleton />}>
      <AuthedProjectsCadresPage />
    </Suspense>
  );
}
