
'use client';

import { useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useProjectStore } from '@/stores/project-store';
import type { Project, Document } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ArrowLeft, CalendarIcon, Loader2, Save, Send } from 'lucide-react';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { DocumentUploader } from '@/components/shared/document-uploader';
import type { DocumentUploaderRef } from '@/lib/types';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import { withAuth } from '@/hooks/withAuth';

function NewDaoPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { user: currentUser, allUsers } = useAuthStore();
    const addProject = useProjectStore((state) => state.addProject);
    const addProjectWithDocuments = useProjectStore((state) => state.addProjectWithDocuments);
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();
    const { addNotification } = useNotificationStore();

    // Form state
    const [isLoading, setIsLoading] = useState(false);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [budget, setBudget] = useState('');
    const [projectMasterId, setProjectMasterId] = useState<string | undefined>();
    const [launchDate, setLaunchDate] = useState<Date>();
    const [actionDate, setActionDate] = useState<Date>(new Date());
    const [documents, setDocuments] = useState<Document[]>([]);
    const [documentErrors, setDocumentErrors] = useState<string[]>([]);
    
    const [isLaunchDatePickerOpen, setIsLaunchDatePickerOpen] = useState(false);
    const [isActionDatePickerOpen, setIsActionDatePickerOpen] = useState(false);
    
    // Upload progress state
    const [isUploading, setIsUploading] = useState(false);
    
    // Ref to access DocumentUploader methods
    const documentUploaderRef = useRef<DocumentUploaderRef>(null);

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
    
    const createProjectBaseData = (): Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'history'> | null => {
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
            stage: PROJECT_STAGES.ELABORATION, // Default stage
            dao: {
                title: title,
                description: description,
                estimatedBudget: Number(budget),
                expectedLaunchDate: launchDate,
                documents: documents,
            },
        };
    }
    
    const handleSaveDraft = async () => {
        const projectData = createProjectBaseData();
        if (!projectData || !currentUser) return;

        setIsLoading(true);

        // Check if there are documents to upload (moved outside try block for error handling)
        const files = documentUploaderRef.current?.getFileObjects() || [];
        const categories = documentUploaderRef.current?.getDocumentCategories() || [];

        try {
            const newProject: Project = {
                id: `dao-${Date.now()}`,
                ...projectData,
                history: [{
                    id: `hist-${Date.now()}`,
                    timestamp: new Date(),
                    userId: currentUser.id,
                    role: 'ST',
                    action: HISTORY_ACTIONS.DAO_DRAFT_SAVED,
                    stage: PROJECT_STAGES.ELABORATION,
                    actionDate: new Date()
                }],
                createdAt: new Date(),
                updatedAt: new Date()
            };
            
            let savedProject: Project | undefined;
            
            if (files.length > 0) {
                // Use the new method for projects with documents with progress tracking
                setIsUploading(true);
                savedProject = await addProjectWithDocuments(newProject, files, categories as any, (progress) => {
                    // Progress is handled by DocumentUploader component
                    // Additional UI feedback could be added here if needed
                });
            } else {
                // Use the existing method for projects without documents
                savedProject = await addProject(newProject);
            }
            
            if (savedProject) {
                // Clear any document upload errors on success
                documentUploaderRef.current?.clearErrors();
                
                toast({
                    title: 'Brouillon Enregistré!',
                    description: `Le DAO "${title}" a été sauvegardé. Vous pouvez continuer à le modifier.`,
                });
                router.push(`/dao/${savedProject.id}`);
            } else {
                toast({
                    variant: 'destructive',
                    title: 'Erreur',
                    description: "La sauvegarde du brouillon a échoué.",
                });
            }
        } catch (error) {
            console.error('Error saving draft:', error);
            
            // Preserve form state and documents on error
            // Form state is automatically preserved since we don't reset the form
            
            // Show user-friendly error message
            const errorMessage = error instanceof Error ? error.message : "La sauvegarde du brouillon a échoué. Veuillez réessayer.";
            
            toast({
                variant: 'destructive',
                title: 'Échec de la sauvegarde',
                description: errorMessage,
                action: files.length > 0 ? (
                    <ToastAction altText="Réessayer le téléversement" onClick={() => handleSaveDraft()}>
                        Réessayer
                    </ToastAction>
                ) : undefined
            });
            
            // If it's a retryable error, suggest retry
            if (error instanceof Error && (
                error.message.includes('réseau') || 
                error.message.includes('timeout') || 
                error.message.includes('serveur')
            )) {
                // Show additional toast with retry option
                setTimeout(() => {
                    toast({
                        title: 'Suggestion',
                        description: 'Cette erreur peut être temporaire. Vous pouvez réessayer la sauvegarde.',
                        action: (
                            <ToastAction altText="Réessayer maintenant" onClick={() => handleSaveDraft()}>
                                Réessayer
                            </ToastAction>
                        )
                    });
                }, 2000);
            }
        } finally {
            setIsLoading(false);
            setIsUploading(false);
        }
    };

    const handleCreateAndSubmit = async (submissionDate: Date) => {
        const projectData = createProjectBaseData();
        if (!currentUser || !projectData) return;

        setIsLoading(true);
        
        // Check if there are documents to upload (moved outside try block for error handling)
        const files = documentUploaderRef.current?.getFileObjects() || [];
        const categories = documentUploaderRef.current?.getDocumentCategories() || [];
        
        try {
            const newProject: Project = {
                id: `dao-${Date.now()}`,
                ...projectData,
                stage: PROJECT_STAGES.VALIDATION_SM, // Set stage to validation
                history: [
                    {
                        id: `hist-create-${Date.now()}`,
                        timestamp: new Date(),
                        userId: currentUser.id,
                        role: 'ST',
                        action: HISTORY_ACTIONS.DAO_CREATED,
                        stage: PROJECT_STAGES.ELABORATION,
                        actionDate: submissionDate, // Use the same date for creation and submission
                        endDate: submissionDate
                    },
                    {
                        id: `hist-submit-${Date.now()}`,
                        timestamp: new Date(),
                        userId: currentUser.id,
                        role: 'ST',
                        action: HISTORY_ACTIONS.DAO_SUBMITTED_SM,
                        stage: PROJECT_STAGES.VALIDATION_SM,
                        actionDate: submissionDate
                    }
                ],
                createdAt: new Date(),
                updatedAt: new Date()
            };
            
            let savedProject: Project | undefined;
            
            if (files.length > 0) {
                // Use the new method for projects with documents with progress tracking
                setIsUploading(true);
                savedProject = await addProjectWithDocuments(newProject, files, categories as any, (progress) => {
                    // Progress is handled by DocumentUploader component
                    // Additional UI feedback could be added here if needed
                });
            } else {
                // Use the existing method for projects without documents
                savedProject = await addProject(newProject);
            }
            
            if (savedProject) {
                // Clear any document upload errors on success
                documentUploaderRef.current?.clearErrors();
                
                const smUser = allUsers.find(u => u.role === 'SM' && u.directionId === savedProject.directionId);
                if (smUser) {
                    await addNotification({
                        userId: smUser.id,
                        actorId: currentUser.id,
                        projectId: savedProject.id,
                        projectName: savedProject.name,
                        message: `Le DAO "${savedProject.name}" vous a été soumis pour validation.`,
                    });
                }

                toast({
                    title: 'DAO soumis!',
                    description: `Le DAO "${title}" a été créé et soumis pour validation.`,
                });
                router.push(`/dao/${savedProject.id}`);
            } else {
                toast({
                    variant: 'destructive',
                    title: 'Erreur',
                    description: "La création et la soumission du DAO ont échoué.",
                });
            }
        } catch (error) {
            console.error('Error creating and submitting DAO:', error);
            
            // Preserve form state and documents on error
            // Form state is automatically preserved since we don't reset the form
            
            // Show user-friendly error message
            const errorMessage = error instanceof Error ? error.message : "La création et la soumission du DAO ont échoué. Veuillez réessayer.";
            
            toast({
                variant: 'destructive',
                title: 'Échec de la soumission',
                description: errorMessage,
                action: files.length > 0 ? (
                    <ToastAction altText="Réessayer la soumission" onClick={() => handleCreateAndSubmit(submissionDate)}>
                        Réessayer
                    </ToastAction>
                ) : undefined
            });
            
            // If it's a retryable error, suggest retry
            if (error instanceof Error && (
                error.message.includes('réseau') || 
                error.message.includes('timeout') || 
                error.message.includes('serveur')
            )) {
                // Show additional toast with retry option
                setTimeout(() => {
                    toast({
                        title: 'Suggestion',
                        description: 'Cette erreur peut être temporaire. Vous pouvez réessayer la soumission.',
                        action: (
                            <ToastAction altText="Réessayer la soumission maintenant" onClick={() => handleCreateAndSubmit(submissionDate)}>
                                Réessayer
                            </ToastAction>
                        )
                    });
                }, 2000);
            }
        } finally {
            setIsLoading(false);
            setIsUploading(false);
        }
    };

    // Handle document upload errors
    const handleDocumentError = (errors: any[]) => {
        const errorMessages = errors.map(error => error.userMessage || error.message);
        setDocumentErrors(errorMessages);
    };

    const isFormSubmittable = !!projectMasterId && !!title && !!budget && !!launchDate && !!description;
    const isFormDisabled = isLoading || isUploading;

    if (!currentUser) return null;

    return (
        <div className="flex min-h-screen w-full flex-col bg-background">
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
                                <DocumentUploader 
                                    ref={documentUploaderRef}
                                    documents={documents} 
                                    setDocuments={setDocuments}
                                    onError={handleDocumentError}
                                    preserveStateOnError={true}
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="justify-end gap-4">
                            <Button variant="secondary" type="button" onClick={handleSaveDraft} loading={isFormDisabled} disabled={!isFormSubmittable || isFormDisabled}>
                                <Save className="mr-2"/>
                                {isUploading ? 'Téléversement...' : 'Enregistrer en brouillon'}
                            </Button>
                             <Dialog onOpenChange={(open) => { if (open) setActionDate(new Date()); }}>
                                <DialogTrigger asChild>
                                    <Button type="button" disabled={!isFormSubmittable || isFormDisabled} loading={isFormDisabled}>
                                        <Send className="mr-2"/>
                                        {isUploading ? 'Téléversement...' : 'Soumettre pour Validation'}
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Confirmer la soumission ?</DialogTitle>
                                        <DialogDescription>
                                            Le DAO sera créé et immédiatement transmis au Service Marché pour validation.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="space-y-2 py-4">
                                        <Label>Date de soumission</Label>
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
                                        <DialogClose asChild><Button variant="outline" disabled={isFormDisabled}>Annuler</Button></DialogClose>
                                        <Button onClick={() => handleCreateAndSubmit(actionDate)} loading={isFormDisabled}>
                                            {isFormDisabled && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                            {isUploading ? 'Téléversement...' : 'Confirmer et Soumettre'}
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

export default withAuth(NewDaoPage, ['ST', 'Admin']);
