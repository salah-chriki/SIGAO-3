
'use client';

import type { Project, User, Document, ProjectStage } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { FileSignature, Send, Save, Check, Users, FileCheck2, ShieldCheck, AlertTriangle, CalendarIcon, X, Download, Trophy, FileText, Slash, Plus, Trash2, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, completePreviousStage } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { LotsList } from './lots-list';
import { MarketsList } from './markets-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { HistoryLog } from '@/components/shared/history-log';
import { PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';
import { LotSection, areLotsValid } from '@/app/dao/new/components/lot-section';
import type { FormLot } from '@/app/dao/new/components/lot-card';


interface StDaoViewProps {
    project: Project;
    user: User;
}

export default function StDaoView({ project: initialProject, user }: StDaoViewProps) {
    const { toast } = useToast();
    const { handleApiError, showSuccess } = useErrorHandler();
    const { projects, updateProject } = useProjectStore();
    const { projectMasters } = useProjectMasterStore();
    const { addNotification } = useNotificationStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const project = projects.find(p => p.id === initialProject.id) || initialProject;

    const directionAbbr = directionAbbrMap.get(project.directionId) || project.directionId;
    const divisionAbbr = divisionAbbrMap.get(project.divisionId) || project.divisionId;

    const isElaboration = project.stage === PROJECT_STAGES.ELABORATION;

    // Get markets that need ST signature (CONTRACTING stage, not signed by ST)
    const pendingSignatureMarkets = project.markets?.filter(
        m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract && !m.contract.signedByST
    ) || [];
    const isContracting = pendingSignatureMarkets.length > 0;

    const isExecutionPhase = [PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION, PROJECT_STAGES.LIQUIDATION, PROJECT_STAGES.CLOSED as ProjectStage].includes(project.stage);
    const isPaymentRejected = project.payment?.status === 'Rejeté par SOR' || project.payment?.status === 'Rejeté par TP';

    const revisions = project.dao.revisions?.filter(r => r.from === 'SM') || [];
    const [isLoading, setIsLoading] = useState(false);
    const [title, setTitle] = useState(project.name);
    const [description, setDescription] = useState(project.dao.description);
    const [budget, setBudget] = useState(String(project.dao.estimatedBudget));
    const [launchDate, setLaunchDate] = useState<Date | undefined>(
        project.dao.expectedLaunchDate ? new Date(project.dao.expectedLaunchDate) : undefined
    );
    const [documents, setDocuments] = useState<Document[]>(project.dao.documents || []);

    // Initialize lots from existing project data or create a default lot
    const initializeLots = (): FormLot[] => {
        if (project.dao.lots && project.dao.lots.length > 0) {
            return project.dao.lots.map(lot => ({
                id: lot.id,
                lotNumber: lot.lotNumber,
                title: lot.title,
                description: lot.description || '',
                estimatedBudget: String(lot.estimatedBudget || 0)
            }));
        }
        // Default: single lot with current budget
        return [{ lotNumber: '1', title: '', description: '', estimatedBudget: String(project.dao.estimatedBudget || '') }];
    };
    const [lots, setLots] = useState<FormLot[]>(initializeLots);

    const [comments, setComments] = useState('');
    const [receptionStatus, setReceptionStatus] = useState<'Validé' | 'Non validé'>('Validé');
    const [commissionMembers, setCommissionMembers] = useState<{ firstName: string; lastName: string }[]>([{ firstName: '', lastName: '' }]);

    // Get awarded bids from lots (new architecture)
    const awardedBids = useMemo(() => {
        return project.dao.lots
            .filter(lot => lot.awardedBidId)
            .map(lot => lot.bids?.find(b => b.id === lot.awardedBidId))
            .filter(Boolean);
    }, [project.dao.lots]);
    const awardedBid = awardedBids[0]; // For backwards compatibility

    const [initialState, setInitialState] = useState({
        title: project.name,
        description: project.dao.description,
        budget: String(project.dao.estimatedBudget),
        launchDate: project.dao.expectedLaunchDate ? new Date(project.dao.expectedLaunchDate) : undefined,
        documents: project.dao.documents || [],
        lots: initializeLots(),
    });
    const [marketReferenceDraft, setMarketReferenceDraft] = useState('');
    const [activeMarketId, setActiveMarketId] = useState<string | null>(null);
    const [isDirty, setIsDirty] = useState(false);
    const [isLaunchDatePickerOpen, setIsLaunchDatePickerOpen] = useState(false);
    const [isActionDatePickerOpen, setIsActionDatePickerOpen] = useState(false);
    const [actionDate, setActionDate] = useState<Date | undefined>();

    const creationDate = useMemo(() => {
        if (project.history && project.history.length > 0) {
            const creationEvent = project.history[0]; // Assuming first event is creation
            return new Date(creationEvent.actionDate ?? creationEvent.timestamp);
        }
        return new Date(project.createdAt); // Fallback to createdAt
    }, [project.history, project.createdAt]);

    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    // Get the latest revision safely (sorted by date)
    const latestSmRevision = revisions.length > 0
        ? [...revisions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
        : null;
    const handleDialogOpen = (open: boolean) => {
        if (!open) {
            setIsActionDatePickerOpen(false);
            return
        };
        const today = new Date();
        const defaultDate = lastActionDate > today ? lastActionDate : today;
        setActionDate(defaultDate);
    };


    useEffect(() => {
        const checkDirty = () => {
            const isLaunchDateSame = launchDate && initialState.launchDate ? launchDate.getTime() === initialState.launchDate.getTime() : launchDate === initialState.launchDate;

            if (
                title !== initialState.title ||
                description !== initialState.description ||
                !isLaunchDateSame ||
                JSON.stringify(documents) !== JSON.stringify(initialState.documents) ||
                JSON.stringify(lots) !== JSON.stringify(initialState.lots)
            ) {
                setIsDirty(true);
            } else {
                setIsDirty(false);
            }
        };
        checkDirty();
    }, [title, description, launchDate, documents, lots, initialState]);

    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (isDirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [isDirty]);


    useEffect(() => {
        if (project) {
            const newLots = initializeLots();
            const newInitialState = {
                title: project.name,
                description: project.dao.description,
                budget: String(project.dao.estimatedBudget),
                launchDate: project.dao.expectedLaunchDate ? new Date(formatDateTime(project.dao.expectedLaunchDate)) : undefined,
                documents: project.dao.documents || [],
                lots: newLots,
            };
            setTitle(newInitialState.title);
            setDescription(newInitialState.description);
            setBudget(newInitialState.budget);
            setLaunchDate(newInitialState.launchDate);
            setDocuments(newInitialState.documents);
            setLots(newLots);
            setInitialState(newInitialState);
            setIsDirty(false);
        }
    }, [project]);

    const handleSaveDraft = async () => {
        setIsLoading(true);
        try {
            // Convert FormLots to model Lots
            const modelLots = lots.map(lot => ({
                id: lot.id,
                lotNumber: lot.lotNumber,
                title: lot.title,
                description: lot.description,
                estimatedBudget: parseFloat(lot.estimatedBudget) || 0
            }));

            const updatedProjectData: Project = {
                ...project,
                dao: {
                    ...project.dao,
                    title: title!,
                    description,
                    expectedLaunchDate: launchDate,
                    documents,
                    lots: modelLots,
                },
                history: [{ timestamp: new Date(), actionDate: new Date(), userId: user.id, action: HISTORY_ACTIONS.DAO_DRAFT_SAVED, stage: project.stage }],
            };
            const updatedProject: Project = { ...project, ...updatedProjectData };
            await updateProject(updatedProject);

            setInitialState({
                title: updatedProjectData.name,
                description: updatedProjectData.dao.description,
                budget: String(updatedProjectData.dao.estimatedBudget),
                launchDate: updatedProjectData.dao.expectedLaunchDate ? new Date(updatedProjectData.dao.expectedLaunchDate) : undefined,
                documents: updatedProjectData.dao.documents,
                lots: lots,
            });

            showSuccess('Succès', 'Brouillon enregistré avec succès.');
        } catch (error) {
            handleApiError(error, 'enregistrement du brouillon');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmitForValidation = async (submissionDate: Date) => {
        // Validate lots
        if (!areLotsValid(lots)) {
            const errorDetails = handleApiError(new Error('Veuillez remplir correctement tous les lots (titre et budget requis).'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }
        if (!title || !launchDate || !description) {
            const errorDetails = handleApiError(new Error('Veuillez remplir tous les champs obligatoires (*).'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }
        setIsLoading(true);
        try {
            setIsDirty(false);

            // Convert FormLots to model Lots
            const modelLots = lots.map(lot => ({
                id: lot.id,
                lotNumber: lot.lotNumber,
                title: lot.title,
                description: lot.description,
                estimatedBudget: parseFloat(lot.estimatedBudget) || 0
            }));

            // Mark the latest untreated revision as treated (sorted by date)
            let updatedRevisions = [...(project.dao.revisions || [])];
            const sortedRevisions = [...updatedRevisions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            const latestUntreated = sortedRevisions.find(r => r.treated === false);
            if (latestUntreated) {
                const indexToUpdate = updatedRevisions.findIndex(r => r.date === latestUntreated.date && r.userId === latestUntreated.userId);
                if (indexToUpdate >= 0) {
                    updatedRevisions[indexToUpdate] = { ...updatedRevisions[indexToUpdate], treated: true };
                }
            }

            const updatedProject: Project = {
                ...project,
                dao: {
                    ...project.dao,
                    title: title,
                    stage: PROJECT_STAGES.VALIDATION_SM,
                    description,
                    expectedLaunchDate: launchDate,
                    documents,
                    lots: modelLots,
                    revisions: updatedRevisions,
                },
                history: [{ timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: HISTORY_ACTIONS.DAO_SUBMITTED_SM, stage: PROJECT_STAGES.VALIDATION_SM }],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id!,
                message: `Le DAO "${project.name}" vous a été soumis pour validation.`,
            });

            showSuccess('Soumis!', 'Le projet a été envoyé au Service Marché pour validation.');
        } catch (error) {
            handleApiError(error, 'soumission du projet pour validation');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSignContract = async (submissionDate: Date, marketId: string, providedReference?: string) => {
        const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
        if (!targetMarket?.contract) return;

        const generatedReference = providedReference?.trim() || targetMarket.reference || `M-${Date.now()}`;

        setIsLoading(true);
        try {
            // Update the specific market's contract
            const updatedMarkets = project.markets!.map(m => {
                if (m.id === marketId || m.reference === marketId) {
                    return {
                        ...m,
                        reference: generatedReference,
                        contract: { ...m.contract!, signedByST: true }
                    };
                }
                return m;
            });

            const updatedProject: Project = {
                ...project,
                markets: updatedMarkets,
                history: [{ timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: `${HISTORY_ACTIONS.CONTRACT_SIGNED_ST}`, stage: targetMarket.stage, marketId: targetMarket.id }],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SB',
                actorId: user.id,
                projectId: project.id,
                message: `Le contrat pour le marché "${generatedReference}" attend l'engagement budgétaire.`,
            });
            showSuccess('Signé!', `Signature technique appliquée pour ${generatedReference}. Le contrat est transmis pour engagement budgétaire.`);
        } catch (error) {
            handleApiError(error, 'signature du contrat');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRequestSuspension = async () => {
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                execution: { ...project.execution!, stopOrder: { requestedBy: user.id, requestDate: new Date() } },
                history: [{ timestamp: new Date(), actionDate: new Date(), userId: user.id, action: HISTORY_ACTIONS.EXECUTION_SUSPENSION_REQUEST, stage: PROJECT_STAGES.EXECUTION }],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Une demande de suspension a été émise pour "${project.name}".`,
            });
            showSuccess("Suspension demandée", "La demande a été transmise au Service Marché.");
        } catch (error) {
            handleApiError(error, 'demande de suspension');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRequestTermination = async (reason: string) => {
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                execution: { ...project.execution!, status: 'Résiliation demandée', termination: { requestedBy: user.id, requestDate: new Date(), reason } },
                history: [{ timestamp: new Date(), actionDate: new Date(), userId: user.id, action: HISTORY_ACTIONS.EXECUTION_TERMINATION_REQUEST, details: reason, stage: PROJECT_STAGES.EXECUTION }],
            };
            await updateProject(updatedProject);
            showSuccess("Résiliation demandée", "La demande a été transmise au Service Marché.");
        } catch (error) {
            handleApiError(error, 'demande de résiliation');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRequestReception = async () => {
        setIsLoading(true);
        try {
            const actionDate = new Date();
            const updatedProject: Project = {
                ...project,
                stage: PROJECT_STAGES.RECEPTION,
                execution: { ...project.execution!, status: 'En attente de réception' },
                history: [{ timestamp: new Date(), actionDate: actionDate, userId: user.id, action: HISTORY_ACTIONS.RECEPTION_REQUESTED, stage: PROJECT_STAGES.RECEPTION }],
            };
            await updateProject(updatedProject);
            showSuccess("Réception Demandée", "Le processus de réception a été initié.");
        } catch (error) {
            handleApiError(error, 'demande de réception');
        } finally {
            setIsLoading(false);
        }
    };

    const handleDesignateCommission = async () => {
        const members = commissionMembers.filter(m => m.firstName && m.lastName).map(m => `${m.firstName} ${m.lastName}`);
        if (members.length === 0) {
            const errorDetails = handleApiError(new Error('Veuillez ajouter au moins un membre valide.'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return false;
        }

        setIsLoading(true);
        try {
            const membersString = members.join(', ');
            const updatedProject: Project = {
                ...project,
                execution: { ...project.execution!, receptionCommission: { members: members, date: new Date() } },
                history: [{ timestamp: new Date(), userId: user.id, action: HISTORY_ACTIONS.RECEPTION_COMMISSION_DESIGNATED, details: `Membres: ${membersString}`, stage: project.stage }],
            };
            await updateProject(updatedProject);
            showSuccess("Commission Désignée", "La commission de réception a été enregistrée.");
            return true; // Indicate success for closing dialog
        } catch (error) {
            handleApiError(error, 'désignation de la commission de réception');
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    const handleReception = async () => {
        if (receptionStatus === 'Non validé' && !comments) {
            const errorDetails = handleApiError(new Error("Les remarques sont obligatoires si la réception n'est pas validée."), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }

        setIsLoading(true);
        try {
            const actionDate = new Date();
            let newStage: ProjectStage = project.stage;
            let executionStatus: NonNullable<Project['execution']>['status'] = project.execution?.status || 'Terminé';
            let historyAction = '';
            let newHistory = project.history;

            if (receptionStatus === 'Validé') {
                newStage = PROJECT_STAGES.LIQUIDATION;
                executionStatus = 'Terminé';
                historyAction = HISTORY_ACTIONS.PROVISIONAL_RECEPTION_VALIDATED;
                newHistory = completePreviousStage(project.history, actionDate);
            } else {
                executionStatus = 'Réception avec réserves';
                historyAction = HISTORY_ACTIONS.PROVISIONAL_RECEPTION_REJECTED;
            }

            const updatedProject: Project = {
                ...project,
                stage: newStage,
                execution: {
                    ...project.execution!,
                    status: executionStatus,
                    receptionReport: { status: receptionStatus, remarks: comments, date: actionDate },
                    invoice: { ...(project.execution?.invoice || {}), date: new Date(), url: "#" } // Simulate invoice submission
                },
                history: [...newHistory, { timestamp: new Date(), actionDate: actionDate, userId: user.id, action: historyAction, details: comments, stage: newStage }],
            };

            await updateProject(updatedProject);

            showSuccess("Réception Traitée", `Le rapport de réception a été enregistré comme: ${receptionStatus}`);
        } catch (error) {
            handleApiError(error, 'traitement de la réception');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCertifyInvoice = async () => {
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                execution: { ...project.execution!, invoice: { ...project.execution!.invoice!, isCertified: true } },
                history: [{ timestamp: new Date(), userId: user.id, action: HISTORY_ACTIONS.INVOICE_CERTIFIED, stage: project.stage }],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `La facture pour "${project.name}" a été certifiée et est prête pour le paiement.`,
            });

            showSuccess("Facture Certifiée", "La facture est prête pour le processus de paiement.");
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Échec de la certification de la facture." });
        } finally {
            setIsLoading(false);
        }
    };

    const handleFinalReception = async () => {
        setIsLoading(true);
        try {
            const actionDate = new Date();
            const updatedProject: Project = {
                ...project,
                stage: PROJECT_STAGES.CLOSED,
                execution: { ...project.execution!, finalReceptionDate: actionDate },
                history: [{ timestamp: new Date(), actionDate: actionDate, userId: user.id, action: HISTORY_ACTIONS.DEFINITIVE_RECEPTION, stage: PROJECT_STAGES.CLOSED }],
            };
            await updateProject(updatedProject);

            showSuccess("Projet Clôturé", "La réception définitive a été prononcée.");
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Échec de la clôture du projet." });
        } finally {
            setIsLoading(false);
        }
    };

    const handlePaymentCorrections = async () => {
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                payment: { ...project.payment!, correctionsSubmitted: true },
                history: [{ timestamp: new Date(), userId: user.id, action: HISTORY_ACTIONS.PAYMENT_CORRECTIONS_SUBMITTED, stage: project.stage }],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Les corrections du dossier de paiement pour "${project.name}" ont été effectuées.`,
            });

            showSuccess("Corrections Soumises", "Les corrections ont été transmises au Service Marché pour resoumission.");
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Échec de la soumission des corrections." });
        } finally {
            setIsLoading(false);
        }
    };

    const selectedProjectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);

    const pmDirectionAbbr = selectedProjectMaster ? directionAbbrMap.get(selectedProjectMaster.directionId) : '';
    const pmDivisionAbbr = selectedProjectMaster ? divisionAbbrMap.get(selectedProjectMaster.divisionId) : '';

    const isFormSubmittable = !!title && !!budget && !!launchDate && !!description;

    const handleMemberChange = (index: number, field: 'firstName' | 'lastName', value: string) => {
        const newMembers = [...commissionMembers];
        newMembers[index][field] = value;
        setCommissionMembers(newMembers);
    };

    const addMember = () => {
        setCommissionMembers([...commissionMembers, { firstName: '', lastName: '' }]);
    };

    const removeMember = (index: number) => {
        if (commissionMembers.length > 1) {
            const newMembers = commissionMembers.filter((_, i) => i !== index);
            setCommissionMembers(newMembers);
        }
    };

    return (
        <Tabs defaultValue="actions" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="actions">Actions & Détails</TabsTrigger>
                <TabsTrigger value="history">Historique</TabsTrigger>
            </TabsList>
            <TabsContent value="actions" className="mt-4">
                <div className="space-y-6">
                    {isElaboration && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Élaboration du DAO</CardTitle>
                                <CardDescription>Modifiez les détails du Dossier d'Appel d'Offres.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {latestSmRevision !== null && latestSmRevision.treated === false && (
                                    <Alert variant="destructive" className="border-red-300 bg-red-50">
                                        <div className="flex items-start">
                                            <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
                                            <div className="ml-3">
                                                <AlertTitle className="text-red-800 font-semibold">
                                                    Corrections requises
                                                </AlertTitle>
                                                <AlertDescription className="text-red-700 mt-2">
                                                    <p className="font-medium">Commentaire :</p>
                                                    <p className="mt-1 italic bg-white p-3 rounded border">"{latestSmRevision.comment}"</p>
                                                    <p className="mt-2 text-sm">
                                                        Veuillez apporter les corrections nécessaires avant de soumettre à nouveau pour validation.
                                                    </p>
                                                </AlertDescription>
                                            </div>
                                        </div>
                                    </Alert>
                                )}

                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label htmlFor="project-title">Titre de l'appel d'offres *</Label>
                                        <Input id="project-title" value={title} onChange={(e) => setTitle(e.target.value)} required disabled={isLoading} className="truncate" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Projet associé</Label>
                                        <Input value={selectedProjectMaster?.title || 'Aucun'} readOnly disabled />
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

                                {/* Lots Section - replaces single budget input */}
                                <LotSection
                                    lots={lots}
                                    onLotsChange={setLots}
                                    disabled={isLoading}
                                />

                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Date prévue pour le lancement *</Label>
                                        <Popover open={isLaunchDatePickerOpen} onOpenChange={setIsLaunchDatePickerOpen}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    variant={"outline"}
                                                    className={cn("w-full justify-start text-left font-normal", !launchDate && "text-muted-foreground")}
                                                    disabled={isLoading}
                                                >
                                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                                    {launchDate ? formatDateTime(launchDate, 'd MMMM yyyy') : <span>Choisir une date</span>}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0">
                                                <Calendar mode="single" selected={launchDate} onSelect={(d) => { if (d) setLaunchDate(d); setIsLaunchDatePickerOpen(false); }} initialFocus />
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="description">Description détaillée *</Label>
                                        <Textarea id="description" placeholder="Une brève description du projet et de ses objectifs." value={description} onChange={(e) => setDescription(e.target.value)} required disabled={isLoading} />
                                    </div>
                                </div>

                                <EditableDaoDocuments
                                    project={project}
                                    user={user}
                                    canEdit={true}
                                    title="Documents du DAO"
                                />

                            </CardContent>
                            <CardFooter>
                                <Button variant="outline" onClick={handleSaveDraft} disabled={isLoading || !isDirty}>
                                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Enregistrer le Brouillon
                                </Button>
                                <Dialog onOpenChange={handleDialogOpen}>
                                    <DialogTrigger asChild>
                                        <Button className="ml-auto" disabled={!isFormSubmittable || isLoading}>
                                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                                            Soumettre pour Validation
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>Confirmer la soumission ?</DialogTitle>
                                            <DialogDescription>
                                                Le DAO sera soumis au Service Marché pour validation. Vous pouvez ajuster la date de soumission si nécessaire.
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
                                                    <Calendar
                                                        mode="single"
                                                        selected={actionDate}
                                                        onSelect={(d) => { if (d) setActionDate(d); setIsActionDatePickerOpen(false); }}
                                                        initialFocus
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        </div>
                                        <DialogFooter>
                                            <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                                            <DialogClose asChild>
                                                <Button onClick={() => handleSubmitForValidation(actionDate!)} disabled={isLoading}>
                                                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                    Confirmer la Soumission
                                                </Button>
                                            </DialogClose>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </CardFooter>
                        </Card>
                    )}

                    {isContracting && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Signature des Marchés</CardTitle>
                                <CardDescription>
                                    {pendingSignatureMarkets.length} marché(s) en attente de votre signature technique.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {pendingSignatureMarkets.map(market => {
                                    const marketLots = market.lots || [];
                                    const totalAwarded = marketLots.reduce((sum, lot) => {
                                        const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                                        return sum + (typeof bid?.amount === 'number' ? bid.amount : 0);
                                    }, 0);
                                    const lotTitles = marketLots.map(l => l.title).filter(Boolean).join(', ') || 'N/A';
                                    const awardedLine = marketLots
                                        .map(lot => {
                                            const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                                            const amount = typeof bid?.amount === 'number' ? `${bid.amount.toLocaleString('fr-FR')} MAD` : '-';
                                            return `Lot ${lot.lotNumber}: ${bid?.companyName || '-'}${amount !== '-' ? ` (${amount})` : ''}`;
                                        })
                                        .join(' • ') || '-';

                                    return (
                                        <div key={market.id || market.reference} className="flex items-center justify-between p-4 border rounded-lg">
                                            <div className="space-y-1">
                                                <p className="font-medium">{market.reference || '-'}</p>
                                                <p className="text-sm text-muted-foreground">Lots: {lotTitles}</p>
                                                <p className="text-sm text-muted-foreground">Attributaires: {awardedLine}</p>
                                                <p className="text-sm font-semibold">Montant attribué: {totalAwarded > 0 ? `${totalAwarded.toLocaleString('fr-FR')} MAD` : '-'}</p>
                                            </div>
                                            <Dialog onOpenChange={(open) => {
                                                if (open) {
                                                    setActiveMarketId(market.id || market.reference || null);
                                                    setMarketReferenceDraft(market.reference || '');
                                                    handleDialogOpen(true);
                                                } else {
                                                    handleDialogOpen(false);
                                                    setActiveMarketId(null);
                                                    setMarketReferenceDraft('');
                                                }
                                            }}>
                                                <DialogTrigger asChild>
                                                    <Button size="sm" disabled={isLoading}>
                                                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSignature className="mr-2 h-4 w-4" />}
                                                        Signer
                                                    </Button>
                                                </DialogTrigger>
                                                <DialogContent>
                                                    <DialogHeader>
                                                        <DialogTitle>Signer le marché {market.reference || 'Nouveau marché'} ?</DialogTitle>
                                                        <DialogDescription>
                                                            Vérifiez la référence et la date avant de signer. Laisser la référence vide pour en générer une automatiquement.
                                                        </DialogDescription>
                                                    </DialogHeader>
                                                    <div className="space-y-4 py-4">
                                                        <div className="space-y-1">
                                                            <Label htmlFor={`market-ref-${market.id || market.reference}`}>Référence du marché (optionnelle)</Label>
                                                            <Input
                                                                id={`market-ref-${market.id || market.reference}`}
                                                                placeholder="Laisser vide pour auto-générer"
                                                                value={activeMarketId === (market.id || market.reference || null) ? marketReferenceDraft : market.reference || ''}
                                                                onChange={(e) => setMarketReferenceDraft(e.target.value)}
                                                            />
                                                            <p className="text-xs text-muted-foreground">Si vide, une référence unique sera générée automatiquement.</p>
                                                        </div>

                                                        <div className="space-y-1">
                                                            <Label>Date de l'action</Label>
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

                                                        <div className="space-y-1 text-sm text-muted-foreground bg-muted/40 rounded-md p-3">
                                                            <p className="font-medium text-foreground">Récapitulatif</p>
                                                            <p>Lots: {lotTitles}</p>
                                                            <p>Attributaires: {awardedLine}</p>
                                                            <p>Montant attribué: {totalAwarded > 0 ? `${totalAwarded.toLocaleString('fr-FR')} MAD` : '-'}</p>
                                                        </div>
                                                    </div>
                                                    <DialogFooter>
                                                        <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                                                        <DialogClose asChild>
                                                            <Button onClick={() => handleSignContract(actionDate!, market.id || market.reference, marketReferenceDraft)} disabled={!actionDate || isLoading}>
                                                                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                                Signer
                                                            </Button>
                                                        </DialogClose>
                                                    </DialogFooter>
                                                </DialogContent>
                                            </Dialog>
                                        </div>
                                    );
                                })}
                            </CardContent>
                        </Card>
                    )}

                    {isExecutionPhase && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Suivi de l'Exécution et du Paiement</CardTitle>
                                <CardDescription>Actions relatives à la phase d'exécution et de paiement du projet.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {isPaymentRejected && !project.payment?.correctionsSubmitted && (
                                    <Alert variant="destructive">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Dossier de Paiement Rejeté</AlertTitle>
                                        <AlertDescription>
                                            Le dossier de paiement a été rejeté. Veuillez fournir les corrections nécessaires.
                                            {project.payment?.sorRemarks && <p className="mt-2 font-semibold">Remarques SOR: {project.payment.sorRemarks}</p>}
                                            {project.payment?.tpRemarks && <p className="mt-2 font-semibold">Remarques TP: {project.payment.tpRemarks}</p>}
                                        </AlertDescription>
                                    </Alert>
                                )}
                                {isPaymentRejected && !project.payment?.correctionsSubmitted && (
                                    <div className="mt-2">
                                        <Button className="w-full" disabled={isLoading} onClick={handlePaymentCorrections}>
                                            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                            Soumettre les Corrections
                                        </Button>
                                    </div>
                                )}
                                {isPaymentRejected && project.payment?.correctionsSubmitted && (
                                    <Alert>
                                        <Check className="h-4 w-4" />
                                        <AlertTitle>Corrections Soumises</AlertTitle>
                                        <AlertDescription>Les corrections ont été transmises au Service Marché pour resoumission.</AlertDescription>
                                    </Alert>
                                )}
                                <div className="flex flex-wrap items-center gap-4">
                                    {project.stage === PROJECT_STAGES.EXECUTION && (
                                        <>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild><Button disabled={!!project.execution?.stopOrder?.requestedBy || isLoading} variant="destructive" className="bg-orange-500 hover:bg-orange-600">
                                                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                                    Demander la Suspension
                                                </Button></AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader><AlertDialogTitle>Demander la suspension de l'exécution ?</AlertDialogTitle><AlertDialogDescription>Une demande sera envoyée au Service Marché pour émettre un ordre d'arrêt.</AlertDialogDescription></AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                        <AlertDialogAction onClick={handleRequestSuspension}>Confirmer</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild><Button disabled={project.execution?.status === 'Suspendu' || isLoading} variant="secondary">
                                                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                                    Demander la Réception des Prestations
                                                </Button></AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader><AlertDialogTitle>Demander la réception ?</AlertDialogTitle><AlertDialogDescription>Le projet passera à l'étape "Réception" et une commission devra être désignée pour valider les prestations du fournisseur.</AlertDialogDescription></AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                        <AlertDialogAction onClick={handleRequestReception}>Demander</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                            <Dialog>
                                                <DialogTrigger asChild><Button variant="destructive" disabled={isLoading}>
                                                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                                    Demander la Résiliation
                                                </Button></DialogTrigger>
                                                <DialogContent>
                                                    <DialogHeader><DialogTitle>Demander la Résiliation du Contrat</DialogTitle><DialogDescription>Veuillez fournir une raison pour cette demande. Ceci est une action sérieuse qui sera examinée par le Service Marché.</DialogDescription></DialogHeader>
                                                    <Textarea placeholder="Motifs de la demande de résiliation..." value={comments} onChange={e => setComments(e.target.value)} />
                                                    <DialogFooter>
                                                        <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                                                        <DialogClose asChild><Button variant="destructive" disabled={!comments || isLoading} onClick={() => handleRequestTermination(comments)}>
                                                            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                            Confirmer la Demande
                                                        </Button></DialogClose>
                                                    </DialogFooter>
                                                </DialogContent>
                                            </Dialog>
                                        </>
                                    )}
                                    {project.stage === PROJECT_STAGES.RECEPTION && !project.execution?.receptionCommission && (
                                        <Dialog onOpenChange={(o) => { if (!o) { setCommissionMembers([{ firstName: '', lastName: '' }]); } }}>
                                            <DialogTrigger asChild><Button disabled={isLoading}>
                                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Users className="mr-2" />}
                                                Désigner la Commission de Réception
                                            </Button></DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader><DialogTitle>Désigner la Commission</DialogTitle></DialogHeader>
                                                <div className="space-y-4 py-4 max-h-[400px] overflow-y-auto pr-2">
                                                    {commissionMembers.map((member, index) => (
                                                        <div key={index} className="flex items-end gap-2">
                                                            <div className="grid gap-1 flex-1">
                                                                <Label htmlFor={`firstName-${index}`}>Prénom</Label>
                                                                <Input id={`firstName-${index}`} value={member.firstName} onChange={e => handleMemberChange(index, 'firstName', e.target.value)} />
                                                            </div>
                                                            <div className="grid gap-1 flex-1">
                                                                <Label htmlFor={`lastName-${index}`}>Nom</Label>
                                                                <Input id={`lastName-${index}`} value={member.lastName} onChange={e => handleMemberChange(index, 'lastName', e.target.value)} />
                                                            </div>
                                                            <Button variant="ghost" size="icon" onClick={() => removeMember(index)} disabled={commissionMembers.length <= 1}>
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    ))}
                                                </div>
                                                <Button variant="outline" size="sm" onClick={addMember} className="mt-2 self-start"><Plus className="mr-2 h-4 w-4" />Ajouter un membre</Button>
                                                <DialogFooter>
                                                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <Button disabled={commissionMembers.every(m => !m.firstName || !m.lastName) || isLoading}>
                                                                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                                Enregistrer
                                                            </Button>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader><AlertDialogTitle>Confirmer la commission ?</AlertDialogTitle><AlertDialogDescription>Les membres seront officiellement désignés pour la commission de réception.</AlertDialogDescription></AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                                <DialogClose asChild>
                                                                    <AlertDialogAction onClick={handleDesignateCommission}>Confirmer</AlertDialogAction>
                                                                </DialogClose>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </DialogFooter>
                                            </DialogContent>
                                        </Dialog>
                                    )}
                                    {project.stage === PROJECT_STAGES.RECEPTION && project.execution?.receptionCommission && !project.execution.receptionReport && (
                                        <Dialog onOpenChange={(o) => !o && setComments('')}>
                                            <DialogTrigger asChild><Button disabled={isLoading}>
                                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2" />}
                                                Valider/Rejeter la Réception
                                            </Button></DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader><DialogTitle>Valider les Prestations</DialogTitle></DialogHeader>
                                                <RadioGroup defaultValue="Validé" onValueChange={(value: 'Validé' | 'Non validé') => setReceptionStatus(value)}>
                                                    <div className="flex items-center space-x-2"><RadioGroupItem value="Validé" id="r-yes" /><Label htmlFor="r-yes">Validé</Label></div>
                                                    <div className="flex items-center space-x-2"><RadioGroupItem value="Non validé" id="r-no" /><Label htmlFor="r-no">Non validé (Constatation des manquements)</Label></div>
                                                </RadioGroup>
                                                {receptionStatus === 'Non validé' && (<><Label htmlFor="reception-remarks">Remarques (obligatoire si non validé)</Label><Textarea id="reception-remarks" value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Constatation des manquements..." /></>)}
                                                <DialogFooter>
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild><Button disabled={(receptionStatus === 'Non validé' && !comments) || isLoading}>
                                                            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                            Enregistrer
                                                        </Button></AlertDialogTrigger>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader><AlertDialogTitle>Enregistrer la décision ?</AlertDialogTitle>
                                                                <AlertDialogDescription>
                                                                    Vous êtes sur le point d'enregistrer le statut de la réception comme "{receptionStatus}".
                                                                    {receptionStatus === 'Validé' ? " Le projet passera à l'étape de Liquidation." : " Des réserves seront notifiées au prestataire."}
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                                <DialogClose asChild><AlertDialogAction onClick={handleReception}>Enregistrer</AlertDialogAction></DialogClose>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </DialogFooter>
                                            </DialogContent>
                                        </Dialog>
                                    )}
                                    {project.stage === PROJECT_STAGES.LIQUIDATION && project.execution?.invoice?.url && !project.execution.invoice.isCertified && (
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild><Button disabled={isLoading}>
                                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileCheck2 className="mr-2" />}
                                                Certifier la Facture
                                            </Button></AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader><AlertDialogTitle>Certifier la facture ?</AlertDialogTitle><AlertDialogDescription>Vous confirmez que les prestations facturées ont été réalisées conformément au contrat. Le dossier sera ensuite préparé pour le paiement.</AlertDialogDescription></AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                    <AlertDialogAction onClick={handleCertifyInvoice}>Certifier</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    )}
                                    {project.stage === PROJECT_STAGES.LIQUIDATION && project.payment?.status === 'Payé' && (
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild><Button className="bg-green-600 hover:bg-green-700" disabled={isLoading}>
                                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2" />}
                                                Prononcer la Réception Définitive
                                            </Button></AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader><AlertDialogTitle>Prononcer la réception définitive ?</AlertDialogTitle><AlertDialogDescription>Cette action clôturera définitivement le projet. Assurez-vous que toutes les obligations contractuelles ont été remplies.</AlertDialogDescription></AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                    <AlertDialogAction onClick={handleFinalReception}>Confirmer</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    )}

                                </div>
                                {project.stage === PROJECT_STAGES.CLOSED && (
                                    <Alert variant="default" className="bg-green-50 border-green-200">
                                        <AlertTitle>Projet Clôturé</AlertTitle>
                                        <AlertDescription>Ce projet est terminé et archivé.</AlertDescription>
                                    </Alert>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {!isElaboration && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Récapitulatif du DAO</CardTitle>
                                <CardDescription>Vue d'ensemble des informations du projet.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="grid md:grid-cols-2 lg:grid-cols-2 gap-4 text-sm">
                                    <div className="space-y-1">
                                        <p className="font-medium text-muted-foreground">Projet Associé</p>
                                        {selectedProjectMaster ? (
                                            <Dialog>
                                                <DialogTrigger asChild>
                                                    <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight min-w-0 max-w-full">
                                                        <span className="truncate block">{selectedProjectMaster.title}</span>
                                                    </Button>
                                                </DialogTrigger>
                                                <DialogContent className="sm:max-w-xl">
                                                    <DialogHeader>
                                                        <DialogTitle>{selectedProjectMaster.title}</DialogTitle>
                                                        <DialogDescription>
                                                            Détails du projet : {selectedProjectMaster.identifier}
                                                        </DialogDescription>
                                                    </DialogHeader>
                                                    <div className="grid gap-4 py-4 text-sm">
                                                        <div className="space-y-1">
                                                            <p className="font-medium text-muted-foreground">Description</p>
                                                            <p className="text-muted-foreground">{selectedProjectMaster.description}</p>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Direction</p>
                                                                <p>{pmDirectionAbbr}</p>
                                                            </div>
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Division</p>
                                                                <p>{pmDivisionAbbr}</p>
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Priorité</p>
                                                                <p><Badge variant="outline">{selectedProjectMaster.priority}</Badge></p>
                                                            </div>
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Date prévue pour le lancement</p>
                                                                <p>{formatDateTime(selectedProjectMaster.expectedLaunchDate, 'd MMMM yyyy')}</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </DialogContent>
                                            </Dialog>
                                        ) : (
                                            <p>N/A</p>
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        <p className="font-medium text-muted-foreground">Direction & Division</p>
                                        <p>{directionAbbr} &gt; {divisionAbbr}</p>
                                    </div>
                                    {project.dao.expectedLaunchDate && (
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">Date de lancement prévue</p>
                                            <p className="font-semibold">{formatDateTime(project.dao.expectedLaunchDate, 'd MMMM yyyy')}</p>
                                        </div>
                                    )}
                                    {/* <div className="space-y-1">
                                        <p className="font-medium text-muted-foreground">Attributaire</p>
                                        {awardedBid ? (
                                            <Dialog>
                                                <DialogTrigger asChild>
                                                    <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight min-w-0 max-w-full">
                                                        <Trophy className="w-4 h-4 text-yellow-500 mr-2 flex-shrink-0" />
                                                        <span className="font-semibold truncate block">{awardedBid.companyName || 'N/A'}</span>
                                                    </Button>
                                                </DialogTrigger>
                                                <DialogContent>
                                                    <DialogHeader>
                                                        <DialogTitle>Détails de l'Attributaire</DialogTitle>
                                                        <DialogDescription>{awardedBid.companyName || 'N/A'}</DialogDescription>
                                                    </DialogHeader>
                                                    <div className="grid gap-4 py-4 text-sm">
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Identifiant Fiscal</p>
                                                                <p>{awardedBid.taxId || 'N/A'}</p>
                                                            </div>
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                                                <p>{formatDateTime(awardedBid.submissionDate, 'd MMMM yyyy')}</p>
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Montant de l'Offre</p>
                                                                <p className="font-semibold">{typeof awardedBid.amount === 'number' ? `${awardedBid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</p>
                                                            </div>
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Délai d'Exécution</p>
                                                                <p>{awardedBid.executionTimeframe || 'N/A'}</p>
                                                            </div>
                                                        </div>
                                                        {awardedBid.observations && (
                                                            <div className="space-y-1">
                                                                <p className="font-medium text-muted-foreground">Observations</p>
                                                                <p className="text-muted-foreground">{awardedBid.observations || 'N/A'}</p>
                                                            </div>
                                                        )}
                                                    </div>
                                                </DialogContent>
                                            </Dialog>
                                        ) : (
                                            <p>N/A</p>
                                        )}
                                    </div> */}
                                    <div>
                                        <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
                                        <p className="text-sm">{project.dao.description}</p>
                                    </div>
                                </div>

                                {/* Lots Section */}
                                <LotsList
                                    lots={project.dao.lots}
                                    defaultCollapsed={project.stage === PROJECT_STAGES.CONTRACTING || project.stage === PROJECT_STAGES.EXECUTION || project.stage === PROJECT_STAGES.RECEPTION || project.stage === PROJECT_STAGES.LIQUIDATION || project.stage === PROJECT_STAGES.CLOSED}
                                />

                                {/* Markets Section - mirror admin view */}
                                {project.markets && project.markets.length > 0 && (
                                    <MarketsList markets={project.markets} />
                                )}

                                {project.bids && project.bids.length > 0 && (
                                    <div>
                                        <h4 className="text-sm font-medium text-muted-foreground mb-2">Soumissionnaires</h4>
                                        <div className="border rounded-lg">
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead>Prestataire</TableHead>
                                                        {/* <TableHead className="text-right">Offre</TableHead> */}
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {project.bids.map(bid => (
                                                        <TableRow key={bid.id}>
                                                            <TableCell className="font-medium flex items-center gap-2">
                                                                {bid.id === awardedBid?.id && <Badge variant="success">Attribué</Badge>}
                                                                {bid.companyName || 'N/A'}
                                                            </TableCell>
                                                            {/* <TableCell className="text-right">
                                                                <Button variant="ghost" size="sm" asChild>
                                                                    <a href={bid.documents?.[0]?.url || '#'} target="_blank" rel="noopener noreferrer">
                                                                        <Download className="mr-2 h-4 w-4" />
                                                                        <span className="sr-only">Voir l'offre</span>
                                                                    </a>
                                                                </Button>
                                                            </TableCell> */}
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    </div>
                                )}
                                {(() => {
                                    // ST can edit when:
                                    // 1. In contracting phase
                                    // 2. In execution phase (but not closed)
                                    // 3. Has revisions that need to be addressed (returned to ST)
                                    // 4. In elaboration phase (always editable)
                                    const stRevisions = revisions.filter(r => r.from === 'SM');
                                    const stRevision = stRevisions.length > 0 ? stRevisions[stRevisions.length - 1] : null;
                                    const stCanEdit = isElaboration ||
                                        !!isContracting ||
                                        (!!isExecutionPhase && project.stage !== PROJECT_STAGES.CLOSED) ||
                                        (stRevision as any)?.treated;
                                    return (
                                        <EditableDaoDocuments
                                            project={project}
                                            user={user}
                                            canEdit={!!stCanEdit}
                                            title="Documents du DAO"
                                        />
                                    );
                                })()}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </TabsContent>
            <TabsContent value="history" className="mt-4">
                <HistoryLog history={project.history} />
            </TabsContent>
        </Tabs>
    );
}
