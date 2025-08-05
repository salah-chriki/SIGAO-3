'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUserStore } from '@/stores/user-store';
import { useProjectStore } from '@/stores/project-store';
import type { Project, Document } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ArrowLeft, CalendarIcon, Loader2, PlusCircle, Save } from 'lucide-react';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { DocumentUploader } from '@/components/shared/document-uploader';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';

export default function NewDaoPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { currentUser } = useUserStore();
    const addProject = useProjectStore((state) => state.addProject);
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    // Form state
    const [isLoading, setIsLoading] = useState(false);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [budget, setBudget] = useState('');
    const [projectMasterId, setProjectMasterId] = useState<string | undefined>();
    const [launchDate, setLaunchDate] = useState<Date>();
    const [actionDate, setActionDate] = useState<Date>(new Date());
    const [documents, setDocuments] = useState<Document[]>([]);
    
    const [isLaunchDatePickerOpen, setIsLaunchDatePickerOpen] = useState(false);
    const [isActionDatePickerOpen, setIsActionDatePickerOpen] = useState(false);

    // Derived state for direction and division from selected project master
    const selectedProjectMaster = useMemo(() => {
        return projectMasters.find(pm => pm.id === projectMasterId);
    }, [projectMasterId, projectMasters]);

    const directionId = selectedProjectMaster?.directionId;
    const divisionId = selectedProjectMaster?.divisionId;

    const directionAbbr = useMemo(() => {
        if (!directionId) return '';
        return directions.find(d => d.id === directionId)?.abbreviation || '';
    }, [directionId, directions]);

    const divisionAbbr = useMemo(() => {
        if (!divisionId) return '';
        return divisions.find(d => d.id === divisionId)?.abbreviation || '';
    }, [divisionId, divisions]);

    const projectMastersForUser = useMemo(() => {
        if (!currentUser) return [];
        if (currentUser.role === 'Admin') return projectMasters;
        return projectMasters.filter(pm => pm.directionId === currentUser.directionId);
    }, [projectMasters, currentUser]);

    const handleProjectMasterChange = (pmId: string) => {
        setProjectMasterId(pmId === 'none' ? undefined : pmId);
    };
    
    const createProjectBaseData = (dateOfAction: Date): Omit<Project, 'id' | 'createdAt' | 'updatedAt'> | null => {
        if (!currentUser || !title || !budget || !launchDate || !projectMasterId || !directionId || !divisionId || !description) {
            toast({
                variant: 'destructive',
                title: 'Erreur',
                description: "Veuillez remplir tous les champs obligatoires (*).",
            });
            return null;
        }
        
        return {
            projectMasterId: projectMasterId,
            name: title,
            initiatorId: currentUser.id,
            initiatorName: currentUser.fullName,
            divisionId,
            directionId,
            stage: PROJECT_STAGES.ELABORATION,
            dao: {
                title: title,
                description: description,
                estimatedBudget: Number(budget),
                expectedLaunchDate: launchDate,
                documents: documents,
            },
            history: [{
                id: `hist-${Date.now()}`,
                timestamp: new Date(),
                userId: currentUser.id,
                role: currentUser.role,
                action: HISTORY_ACTIONS.DAO_CREATED,
                stage: PROJECT_STAGES.ELABORATION,
                actionDate: dateOfAction
            }],
        };
    }
    
    const handleSaveDraft = async () => {
        const projectData = createProjectBaseData(new Date());
        if (!projectData || !currentUser) return;

        setIsLoading(true);

        const newProject: Project = {
            id: `dao-${Date.now()}`,
            ...projectData,
            createdAt: new Date(),
            updatedAt: new Date()
        };
        
        // Modify the action text for draft
        newProject.history[0].action = HISTORY_ACTIONS.DAO_DRAFT_SAVED;

        const savedProject = await addProject(newProject);
        setIsLoading(false);
        
        if (savedProject) {
            toast({
                title: 'Brouillon Enregistré!',
                description: `Le DAO "${title}" a été sauvegardé. Vous pouvez continuer à le modifier.`,
            });
            router.push(`/daos/${savedProject.id}`);
        }
    };

    const handleCreateAndContinue = async () => {
        const projectData = createProjectBaseData(actionDate);
        if (!projectData || !currentUser) return;

        setIsLoading(true);
        const newProject: Project = {
            id: `dao-${Date.now()}`,
            ...projectData,
            createdAt: new Date(),
            updatedAt: new Date()
        };
        
        const savedProject = await addProject(newProject);
        
        if(savedProject) {
            toast({
                title: 'DAO créé!',
                description: `Le DAO "${title}" a été créé. Vous pouvez maintenant finaliser les détails.`,
            });
            router.push(`/daos/${savedProject.id}`);
        } else {
            toast({
                variant: 'destructive',
                title: 'Erreur',
                description: "La création du DAO a échoué.",
            });
            setIsLoading(false);
            return;
        }
    };

    const isFormSubmittable = !!projectMasterId && !!title && !!budget && !!launchDate && !!description;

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
                        <h1 className="text-3xl md:text-4xl font-bold font-headline">Créer un Nouvel Appel d'Offres (DAO)</h1>
                        <p className="text-lg text-muted-foreground">Remplissez les détails ci-dessous pour lancer un nouveau DAO.</p>
                    </div>
                </div>
                <form onSubmit={(e) => e.preventDefault()}>
                    <Card>
                        <CardHeader>
                            <CardTitle>Détails du DAO</CardTitle>
                            <CardDescription>Fournissez toutes les informations nécessaires pour le dossier d'appel d'offres.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="grid md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <Label htmlFor="project-title">Titre de l'appel d'offres *</Label>
                                    <Input id="project-title" placeholder="e.g., Rénovation du Système IT" value={title} onChange={(e) => setTitle(e.target.value)} required />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="project-master">Projet associé *</Label>
                                    <Select value={projectMasterId || ''} onValueChange={handleProjectMasterChange}>
                                        <SelectTrigger id="project-master">
                                            <SelectValue placeholder="Sélectionner un projet ..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {projectMastersForUser.map(pm => (
                                                <SelectItem key={pm.id} value={pm.id}>
                                                    {pm.title}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6">
                                 <div className="space-y-2">
                                    <Label>Direction</Label>
                                    <Input value={directionAbbr} readOnly disabled />
                                </div>
                                <div className="space-y-2">
                                    <Label>Division</Label>
                                    <Input value={divisionAbbr} readOnly disabled />
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6">
                                 <div className="space-y-2">
                                    <Label htmlFor="budget">Montant estimé (MAD) *</Label>
                                    <Input id="budget" type="number" placeholder="e.g., 1500000" value={budget} onChange={(e) => setBudget(e.target.value)} required />
                                </div>
                                <div className="space-y-2">
                                    <Label>Date prévue pour le lancement *</Label>
                                    <Popover open={isLaunchDatePickerOpen} onOpenChange={setIsLaunchDatePickerOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant={"outline"}
                                                className={cn("w-full justify-start text-left font-normal", !launchDate && "text-muted-foreground")}
                                            >
                                                <CalendarIcon className="mr-2 h-4 w-4" />
                                                {launchDate ? format(launchDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0">
                                            <Calendar
                                                mode="single"
                                                selected={launchDate}
                                                onSelect={(d) => { if (d) setLaunchDate(d); setIsLaunchDatePickerOpen(false); }}
                                                initialFocus
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="description">Description détaillée *</Label>
                                <Textarea id="description" placeholder="Une brève description du projet et de ses objectifs." value={description} onChange={(e) => setDescription(e.target.value)} required/>
                            </div>
                           
                            <div className="space-y-2">
                                <Label>Documents attachés</Label>
                                <DocumentUploader documents={documents} setDocuments={setDocuments} />
                            </div>
                        </CardContent>
                        <CardFooter className="justify-end gap-4">
                            <Button variant="secondary" type="button" onClick={handleSaveDraft} disabled={isLoading || !isFormSubmittable}>
                                {isLoading ? <Loader2 className="mr-2 animate-spin"/> : <Save className="mr-2"/>}
                                Enregistrer en brouillon
                            </Button>
                             <Dialog onOpenChange={(open) => { if (open) setActionDate(new Date()); }}>
                                <DialogTrigger asChild>
                                    <Button type="button" disabled={isLoading || !isFormSubmittable}>
                                        <PlusCircle className="mr-2"/>Créer et Continuer
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Confirmer la création ?</DialogTitle>
                                        <DialogDescription>
                                            Le DAO sera créé avec les informations fournies.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="space-y-2 py-4">
                                        <Label>Date de création</Label>
                                        <Popover open={isActionDatePickerOpen} onOpenChange={setIsActionDatePickerOpen}>
                                            <PopoverTrigger asChild>
                                                <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}>
                                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                                    {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0">
                                                <Calendar mode="single" selected={actionDate} onSelect={(d) => { if (d) setActionDate(d); setIsActionDatePickerOpen(false); }} initialFocus />
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                    <DialogFooter>
                                        <DialogClose asChild><Button variant="outline" disabled={isLoading}>Annuler</Button></DialogClose>
                                        <Button onClick={handleCreateAndContinue} disabled={isLoading}>
                                            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                            Confirmer
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardFooter>
                    </Card>
                </form>
            </main>
        </div>
    );
}

    