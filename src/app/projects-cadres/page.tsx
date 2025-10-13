'use client';

import { useState, useEffect, useMemo } from 'react';
import type { ProjectMaster, Priority, Nature, PassationMode } from '@/lib/types';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Trash2, CalendarIcon, ArrowLeft, Library, AlertCircle, RefreshCw } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Switch } from '@/components/ui/switch';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { FilterSkeleton } from '@/components/ui/loading-skeletons/filter-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { formatDateTime } from '@/lib/formatDateTime';

const priorities: Priority[] = ['Faible', 'Moyenne', 'Élevée'];
const natures: Nature[] = ["Fournitures", "Services", "Travaux"];
const passationModes: PassationMode[] = ["AO", "BC"];

// Loading skeleton component for the table that matches the actual table structure
function ProjectsCadresTableSkeleton() {
  const tableRows = 5;
  
  return (
    <Table 
      role="status" 
      aria-busy="true" 
      aria-label="Chargement des données des projets"
    >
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

// Error display component
interface ProjectsCadresErrorProps {
  error: string;
  onRetry: () => void;
}

function ProjectsCadresError({ error, onRetry }: ProjectsCadresErrorProps) {
  return (
    <Alert variant="destructive">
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
function ProjectsCadresEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Library className="h-12 w-12 text-muted-foreground mb-4" />
      <h3 className="text-lg font-semibold mb-2">Aucun projet disponible</h3>
      <p className="text-muted-foreground max-w-md">
        Il n'y a actuellement aucun projet à afficher.
        Les projets apparaîtront ici une fois qu'ils seront créés.
      </p>
    </div>
  );
}

function ProjectsCadresPage() {
    const { toast } = useToast();
    const { handleApiError, showSuccess } = useErrorHandler();
    const router = useRouter();
    const { user: currentUser } = useAuthStore();
    const { projectMasters, fetchProjectMasters, _loading, _error, _hydrated } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    // Fetch project masters on component mount
    useEffect(() => {
      fetchProjectMasters();
    }, [fetchProjectMasters]);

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
    const [startDate, setStartDate] = useState<Date>();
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

    const projectMastersForUser = useMemo(() => {
        if (!currentUser) return [];
        if (currentUser.role === 'Admin') {
            return projectMasters;
        }
        return projectMasters.filter(pm => pm.directionId === currentUser.directionId);
    }, [projectMasters, currentUser]);


    const filteredProjectMasters = useMemo(() => {
        return projectMastersForUser.filter((pm: ProjectMaster) => {
            const searchLower = filters.search.toLowerCase();
            const textMatch = filters.search === '' ||
                pm.title.toLowerCase().includes(searchLower) ||
                pm.identifier.toLowerCase().includes(searchLower);

            const directionMatch = filters.direction === 'all' || pm.directionId === filters.direction;
            const priorityMatch = filters.priority === 'all' || pm.priority === filters.priority;

            return textMatch && directionMatch && priorityMatch;
        });
    }, [projectMastersForUser, filters]);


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
        setStartDate(undefined);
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
            setStartDate(new Date(project.startDate));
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
        if (!title || !directionId || !divisionId || !startDate) {
            const errorDetails = handleApiError(new Error('Veuillez remplir tous les champs obligatoires.'), 'validation de formulaire');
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
            startDate,
            nature,
            passationMode,
            isPpm,
        };

        try {
            const { addProjectMaster, updateProjectMaster } = useProjectMasterStore.getState();
            if (editingProject) {
                await updateProjectMaster(editingProject.id, projectData);
                showSuccess('Succès', 'Projet mis à jour.');
            } else {
                await addProjectMaster(projectData);
                showSuccess('Succès', 'Projet créé avec succès.');
            }
        } catch (error) {
            console.error("Failed to save project:", error);
            const errorDetails = handleApiError(error, editingProject ? 'mise à jour projet' : 'création projet');
            toast({
                variant: 'destructive',
                title: 'Erreur',
                description: errorDetails.userMessage,
            });
        } finally {
            setIsDialogOpen(false);
            resetForm();
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingProject) return;
        
        try {
            const { deleteProjectMaster } = useProjectMasterStore.getState();
            await deleteProjectMaster(deletingProject.id);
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

    const priorityColor: Record<Priority, string> = {
        'Élevée': 'bg-destructive/20 text-destructive border-destructive/30',
        'Moyenne': 'bg-primary/20 text-primary border-primary/30',
        'Faible': 'bg-secondary text-secondary-foreground border-border',
    };

    const canCreateProject = currentUser?.role === 'ST' && currentUser.projectAccesses && currentUser.projectAccesses.length > 0;

    // Retry function that resets the hydrated state to force refetch
    const handleRetry = () => {
        // Reset the hydrated state in the store to force a refetch
        useProjectMasterStore.setState({
            _hydrated: false,
            _error: null
        });
        fetchProjectMasters();
    };

    // Show loading state
    if (_loading && !_hydrated) {
      return <ProjectsCadresPageSkeleton />;
    }

    // Show error state
    if (_error && !_loading) {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-4">
                <Library className="w-8 h-8 text-primary" />
                <div>
                  <CardTitle>Liste des projets</CardTitle>
                  <CardDescription>Une erreur est survenue lors du chargement</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ProjectsCadresError error={_error} onRetry={handleRetry} />
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
        <div>
            <Card>
                <CardHeader>
                    <div className="flex justify-between">
                        <div className="flex items-center gap-4">
                            <Library className="w-8 h-8 text-primary" />
                            <div>
                                <CardTitle>Liste des projets ({filteredProjectMasters.length})</CardTitle>
                                <CardDescription>
                                    Ces projets servent à regrouper plusieurs appels d'offres sous une même entité thématique ou budgétaire.
                                </CardDescription>
                            </div>
                        </div>
                        {canCreateProject && (
                            <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) resetForm(); setIsDialogOpen(open); }}>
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
                                    <div className="grid gap-4 py-4">
                                        {/* Identifier is auto-generated and not editable */}
                                        {editingProject && (
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label htmlFor="identifier">Identifiant</Label>
                                                    <Input id="identifier" value={editingProject.identifier} readOnly />
                                                    <p className="text-sm text-muted-foreground">L'identifiant est généré automatiquement et ne peut pas être modifié.</p>
                                                </div>
                                            </div>
                                        )}
                                        <div className="grid grid-cols-1">
                                            <div className="space-y-2">
                                                <Label htmlFor="title">Titre *</Label>
                                                <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="description">Description</Label>
                                            <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} />
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="direction">Direction *</Label>
                                                <Select value={directionId} onValueChange={handleDirectionChange}>
                                                    <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                                                    <SelectContent>{operationalDirections.map(d => <SelectItem key={d.id} value={d.id}>{d.abbreviation}</SelectItem>)}</SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="division">Division *</Label>
                                                <Select value={divisionId} onValueChange={setDivisionId} disabled={!directionId}>
                                                    <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                                                    <SelectContent>{availableDivisions.map((d: any) => <SelectItem key={d.id} value={d.id}>{d.abbreviation}</SelectItem>)}</SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="priority">Priorité</Label>
                                                <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                                    <SelectContent>{priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="start-date">Date prévue pour le lancement *</Label>
                                                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                                    <PopoverTrigger asChild>
                                                        <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !startDate && "text-muted-foreground")}>
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {startDate ? formatDateTime(startDate, 'd MMMM yyyy') : <span>Choisir une date</span>}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0">
                                                        <Calendar mode="single" selected={startDate} onSelect={(date) => { if (date) { setStartDate(date) }; setIsDatePickerOpen(false); }} initialFocus />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="nature">Nature des travaux</Label>
                                                <Select value={nature} onValueChange={(v) => setNature(v as Nature)}>
                                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                                    <SelectContent>{natures.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="passationMode">Mode passation</Label>
                                                <Select value={passationMode} onValueChange={(v) => setPassationMode(v as PassationMode)}>
                                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                                    <SelectContent>{passationModes.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <Switch id="ppm-switch" checked={isPpm} onCheckedChange={setIsPpm} />
                                            <Label htmlFor="ppm-switch">Projet PPM</Label>
                                        </div>
                                    </div>
                                    <DialogFooter>
                                        <DialogClose asChild><Button variant="outline" onClick={() => setIsDialogOpen(false)}>Annuler</Button></DialogClose>
                                        <Button onClick={handleSave} disabled={!title || !directionId || !divisionId || !startDate}>Sauvegarder</Button>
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
                                onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                            />
                        </div>
                        {currentUser?.role === 'Admin' && (
                            <div className="grid gap-2 flex-1">
                                <Label htmlFor="direction-filter">Direction</Label>
                                <Select value={filters.direction} onValueChange={(value) => setFilters(prev => ({ ...prev, direction: value }))}>
                                    <SelectTrigger id="direction-filter"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Toutes les directions</SelectItem>
                                        {operationalDirections.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="grid gap-2 flex-1">
                            <Label htmlFor="priority-filter">Priorité</Label>
                            <Select value={filters.priority} onValueChange={(value) => setFilters(prev => ({ ...prev, priority: value as Priority | 'all' }))}>
                                <SelectTrigger id="priority-filter"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Toutes les priorités</SelectItem>
                                    {priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    {filteredProjectMasters.length > 0 ? (
                        <ScrollArea className="h-[520px]">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="text-center">Identifiant</TableHead>
                                        <TableHead className="text-center">Titre</TableHead>
                                        <TableHead className="text-center">Direction / Division</TableHead>            
                                        <TableHead className="text-center">Priorité</TableHead>
                                        <TableHead className="text-center">Date prévue pour le lancement</TableHead>
                                        <TableHead className="text-center">Nature des travaux</TableHead>
                                        <TableHead className="text-center">Mode passation</TableHead>
                                        <TableHead className="text-center">Projet PPM</TableHead>
                                        <TableHead className="text-center">Créé le</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredProjectMasters.map((project: ProjectMaster) => (
                                        <TableRow key={project.id}>
                                            <TableCell className="font-mono text-xs text-center">{project.identifier}</TableCell>
                                            <TableCell className="font-medium text-center">
                                                <TransitionLink href={`/projects-cadres/${project.id}`} className="hover:underline">{project.title}</TransitionLink>
                                            </TableCell>
                                            <TableCell className="text-center">{directionMap.get(project.directionId) || project.directionId} &gt; {divisionMap.get(project.divisionId) || project.divisionId}</TableCell>
                                            <TableCell className="text-center"><Badge className={cn(priorityColor[project.priority as keyof typeof priorityColor])}>{project.priority}</Badge></TableCell>
                                            <TableCell className="text-center">{project.startDate ? formatDateTime(project.startDate, 'dd/MM/yyyy') : ''}</TableCell>
                                            <TableCell className="text-center">{project.nature}</TableCell>
                                            <TableCell className="text-center">{project.passationMode}</TableCell>
                                            <TableCell className="text-center">
                                                <Badge className={project.isPpm ? 'bg-green-100 text-green-800 border-green-200' : 'bg-gray-100 text-gray-800 border-gray-200'}>
                                                    {project.isPpm ? 'Oui' : 'Non'}
                                                </Badge>
                                            </TableCell>
                                        <TableCell className="text-center">{project.createdAt ? formatDateTime(project.createdAt, 'dd/MM/yyyy') : ''}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </ScrollArea>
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

export default withAuth(ProjectsCadresPage, ['Admin', 'ST']);