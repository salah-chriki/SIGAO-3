
'use client';

import type { Project, User, Document, ProjectStage, Priority, Nature, PassationMode } from '@/lib/types';
import { actionDateDisabled } from '@/lib/action-date';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { FileSignature, Send, Save, Check, Users, FileCheck2, ShieldCheck, AlertTriangle, CalendarIcon, FileText, Plus, Trash2, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { isFlagOn } from '@/lib/feature-flags';
import { useNotificationStore } from '@/stores/notification-store';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, completePreviousStage } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DaoDetails } from './dao-details';
import { HistoryLog } from '@/components/shared/history-log';
import { ProvisionalTimeline } from './provisional-timeline';
import { PROJECT_STAGES, HISTORY_ACTIONS, isClosedUnsuccessful } from '@/lib/organization';
import { formatDateTime, toApiDate, parseApiDate } from '@/lib/formatDateTime';
import { LotSection, areLotsValid } from '@/app/dao/new/components/lot-section';
import type { FormLot } from '@/app/dao/new/components/lot-card';
import { hasUserPermission } from '@/lib/user-permissions';
import { DocumentChecklist } from '@/components/shared/document-checklist';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
// import { useDocumentValidation } from '@/hooks/useDocumentValidation'; // Disabled — validation feature turned off
import { checkPhaseGating, getPhaseGatingWarningMessage } from '@/lib/phase-gating';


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

    // perf/adr/0002 step 3 (PER_VIEW_DATA): the page passes the project it just fetched; a copy in the list can be older
    const project = isFlagOn('PER_VIEW_DATA') ? initialProject : projects.find(p => p.id === initialProject.id) || initialProject;

    const directionAbbr = directionAbbrMap.get(project.directionId) || project.directionId;
    const divisionAbbr = divisionAbbrMap.get(project.divisionId) || project.divisionId;

    const isElaboration = project.stage === PROJECT_STAGES.ELABORATION;

    // Get markets that need ST signature (CONTRACTING stage, not signed by ST)
    const pendingSignatureMarkets = project.markets?.filter(
        m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract?.signedByHolder && !m.contract?.signedByST
    ) || [];
    const isContracting = pendingSignatureMarkets.length > 0;

    const isExecutionPhase = project.stage ? [PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION, PROJECT_STAGES.LIQUIDATION, PROJECT_STAGES.CLOSED as ProjectStage].includes(project.stage) : false;
    const isPaymentRejected = project.payment?.status === 'Rejeté par SOR' || project.payment?.status === 'Rejeté par TP';

    const revisions = project.dao.revisions?.filter(r => r.from === 'SM') || [];
    const [isLoading, setIsLoading] = useState(false);
    const [title, setTitle] = useState(project.name);
    const [description, setDescription] = useState(project.dao.description);
    const [budget, setBudget] = useState(String(project.dao.estimatedBudget));
    const [launchDate, setLaunchDate] = useState<Date | undefined>(
        parseApiDate(project.dao.expectedLaunchDate) ?? undefined
    );
    const [priority, setPriority] = useState<Priority>((project.dao.priority as Priority) || 'Moyenne');
    const [nature, setNature] = useState<Nature>((project.dao.nature as Nature) || 'Services');
    const [passationMode, setPassationMode] = useState<PassationMode>(
        ['AO', 'BC'].includes(project.dao.passationMode || '') ? (project.dao.passationMode as PassationMode) : 'AO'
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
    const [projectMasterId, setProjectMasterId] = useState<string | undefined>(project.projectMasterId);
    const [activeTab, setActiveTab] = useState("actions");
    const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');

    // Document consultation hook (must be at top level)
    const { getConsultedIds } = useDocumentConsultation(project.id || '');
    // const { getAllValidations } = useDocumentValidation(project.id || ''); // Disabled — validation feature turned off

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

    const [initialState, setInitialState] = useState({
        title: project.name,
        description: project.dao.description,
        budget: String(project.dao.estimatedBudget),
        launchDate: project.dao.expectedLaunchDate ? new Date(project.dao.expectedLaunchDate) : undefined,
        priority: project.dao.priority || 'Moyenne',
        nature: project.dao.nature || 'Services',
        passationMode: project.dao.passationMode || 'AO',
        documents: project.dao.documents || [],
        lots: initializeLots(),
        projectMasterId: project.projectMasterId,
    });
    const [isDirty, setIsDirty] = useState(false);
    const [isLaunchDatePickerOpen, setIsLaunchDatePickerOpen] = useState(false);
    const [isActionDatePickerOpen, setIsActionDatePickerOpen] = useState(false);
    const [actionDate, setActionDate] = useState<Date | undefined>();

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
        const defaultDate = today;
        setActionDate(defaultDate);
    };


    useEffect(() => {
        const checkDirty = () => {
            const isLaunchDateSame = launchDate && initialState.launchDate ? launchDate.getTime() === initialState.launchDate.getTime() : launchDate === initialState.launchDate;

            if (
                title !== initialState.title ||
                description !== initialState.description ||
                !isLaunchDateSame ||
                priority !== initialState.priority ||
                nature !== initialState.nature ||
                passationMode !== initialState.passationMode ||
                projectMasterId !== initialState.projectMasterId ||
                JSON.stringify(documents) !== JSON.stringify(initialState.documents) ||
                JSON.stringify(lots) !== JSON.stringify(initialState.lots)
            ) {
                setIsDirty(true);
            } else {
                setIsDirty(false);
            }
        };
        checkDirty();
    }, [title, description, launchDate, documents, lots, priority, nature, passationMode, projectMasterId, initialState]);




    const handleProjectMasterChange = (newPmId: string) => {
        setProjectMasterId(newPmId);

        // Find the project master and update fields immediately
        const pm = projectMasters.find(p => String(p.id) === String(newPmId));

        if (pm) {
            // Update Priority (with fallback to current or default)
            const newPriority = (pm.priority as Priority) || 'Moyenne';
            setPriority(newPriority);

            // Update Nature
            const newNature = (pm.nature as Nature) || 'Services';
            setNature(newNature);

            // Update Passation Mode
            const newMode = (pm.passationMode as PassationMode) || 'AO';
            setPassationMode(newMode);

            if (pm.expectedLaunchDate) {
                setLaunchDate(parseApiDate(pm.expectedLaunchDate) ?? undefined);
            }
        }
    };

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
                    title: title || '',
                    description,
                    priority,
                    nature,
                    passationMode,
                    expectedLaunchDate: toApiDate(launchDate),
                    documents,
                    lots: modelLots,
                },
                projectMasterId,
                history: [{ timestamp: new Date(), actionDate: toApiDate(new Date()), userId: user.id, action: HISTORY_ACTIONS.DAO_DRAFT_SAVED, stage: project.stage }],
            };
            const updatedProject: Project = { ...project, ...updatedProjectData };
            await updateProject(updatedProject);

            setInitialState({
                title: title || '',
                description,
                budget,
                launchDate,
                priority,
                nature,
                passationMode,
                documents,
                lots: [...lots],
                projectMasterId,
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
        if (!title || !launchDate) {
            const errorDetails = handleApiError(new Error('Veuillez remplir tous les champs obligatoires (*).'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }

        // Check document requirements and consultation
        // Validation map disabled — validation feature turned off
        const gatingCheck = checkPhaseGating(documents, PROJECT_STAGES.ELABORATION, getConsultedIds(), undefined, user.id);
        if (!gatingCheck.canAdvance) {
            toast({
                title: 'Avertissement',
                            description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.ELABORATION),
                            duration: 10000,
            });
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
                    priority,
                    nature,
                    passationMode,
                    expectedLaunchDate: toApiDate(launchDate),
                    documents,
                    lots: modelLots,
                    revisions: updatedRevisions,
                },
                projectMasterId,
                history: [{ timestamp: new Date(), actionDate: toApiDate(submissionDate), userId: user.id, action: HISTORY_ACTIONS.DAO_SUBMITTED_SM, stage: PROJECT_STAGES.VALIDATION_SM }],
            };
            await updateProject(updatedProject);

            // Manually refresh initial state after submission
            setInitialState({
                title: title || '',
                description,
                budget,
                launchDate,
                priority,
                nature,
                passationMode,
                documents,
                lots: [...lots],
                projectMasterId,
            });
            setIsDirty(false);

            if (project.id) {
                await addNotification({
                    userRole: 'SM',
                    actorId: user.id,
                    projectId: project.id,
                    message: `Le DAO "${project.name}" vous a été soumis pour validation.`,
                });
            }

            showSuccess('Soumis!', 'Le projet a été envoyé au Service Marché pour validation.');
        } catch (error) {
            handleApiError(error, 'soumission du projet pour validation');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSignContract = async (submissionDate: Date, marketId?: string) => {
        const targetMarket = project.markets?.find(m => m.id === marketId);
        if (!targetMarket?.contract) return;

        setIsLoading(true);
        try {
            // Update the specific market's contract (reference is assigned in SM's handleHolderSignature)
            const updatedMarkets = (project.markets || []).map(m => {
                if (m.id === marketId) {
                    return {
                        ...m,
                        contract: m.contract ? { ...m.contract, signedByST: true } : undefined
                    };
                }
                return m;
            });

            const updatedProject: Project = {
                ...project,
                markets: updatedMarkets,
                history: [{ timestamp: new Date(), actionDate: toApiDate(submissionDate), userId: user.id, action: `${HISTORY_ACTIONS.CONTRACT_SIGNED_ST}`, stage: targetMarket.stage, marketId: targetMarket.id }],
            };
            await updateProject(updatedProject);

            if (project.id) {
                await addNotification({
                    userRole: 'SB',
                    actorId: user.id,
                    projectId: project.id,
                    message: `Le contrat pour le marché "${targetMarket.reference}" attend l'engagement budgétaire.`,
                });
            }
            showSuccess('Signé!', `Signature technique appliquée pour ${targetMarket.reference}. Le contrat est transmis pour engagement budgétaire.`);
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
                execution: project.execution ? { ...project.execution, stopOrder: { requestedBy: user.id, requestDate: new Date() } } : undefined,
                history: [{ timestamp: new Date(), actionDate: toApiDate(new Date()), userId: user.id, action: HISTORY_ACTIONS.EXECUTION_SUSPENSION_REQUEST, stage: PROJECT_STAGES.EXECUTION }],
            };
            await updateProject(updatedProject);

            if (project.id) {
                await addNotification({
                    userRole: 'SM',
                    actorId: user.id,
                    projectId: project.id,
                    message: `Une demande de suspension a été émise pour "${project.name}".`,
                });
            }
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
                execution: project.execution ? { ...project.execution, status: 'Résiliation demandée', termination: { requestedBy: user.id, requestDate: new Date(), reason } } : undefined,
                history: [{ timestamp: new Date(), actionDate: toApiDate(new Date()), userId: user.id, action: HISTORY_ACTIONS.EXECUTION_TERMINATION_REQUEST, details: reason, stage: PROJECT_STAGES.EXECUTION }],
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
                history: [{ timestamp: new Date(), actionDate: toApiDate(actionDate), userId: user.id, action: HISTORY_ACTIONS.RECEPTION_REQUESTED, stage: PROJECT_STAGES.RECEPTION }],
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
            let newStage: ProjectStage = project.stage || PROJECT_STAGES.RECEPTION;
            let executionStatus: NonNullable<Project['execution']>['status'] = project.execution?.status || 'Terminé';
            let historyAction = '';
            let newHistory = project.history;

            if (receptionStatus === 'Validé') {
                newStage = PROJECT_STAGES.LIQUIDATION;
                executionStatus = 'Terminé';
                historyAction = HISTORY_ACTIONS.PROVISIONAL_RECEPTION_VALIDATED;
                newHistory = completePreviousStage(project.history, actionDate);
            } else {
                executionStatus = 'Réception non validée';
                historyAction = HISTORY_ACTIONS.PROVISIONAL_RECEPTION_REJECTED;
            }

            const updatedProject: Project = {
                ...project,
                stage: newStage,
                execution: project.execution ? {
                    ...project.execution,
                    status: executionStatus,
                    receptionReport: { status: receptionStatus, remarks: comments, date: actionDate },
                    invoice: { ...(project.execution?.invoice || {}), date: new Date(), url: "#" } // Simulate invoice submission
                } : undefined,
                history: [...newHistory, { timestamp: new Date(), actionDate: toApiDate(actionDate), userId: user.id, action: historyAction, details: comments, stage: newStage }],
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
                execution: project.execution?.invoice ? { ...project.execution, invoice: { ...project.execution.invoice, isCertified: true } } : project.execution,
                history: [{ timestamp: new Date(), userId: user.id, action: HISTORY_ACTIONS.INVOICE_CERTIFIED, stage: project.stage }],
            };
            await updateProject(updatedProject);

            if (project.id) {
                await addNotification({
                    userRole: 'SM',
                    actorId: user.id,
                    projectId: project.id,
                    message: `La facture pour "${project.name}" a été certifiée et est prête pour le paiement.`,
                });
            }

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
                execution: project.execution ? { ...project.execution, finalReceptionDate: actionDate } : undefined,
                history: [{ timestamp: new Date(), actionDate: toApiDate(actionDate), userId: user.id, action: HISTORY_ACTIONS.DEFINITIVE_RECEPTION, stage: PROJECT_STAGES.CLOSED }],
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
                payment: project.payment ? { ...project.payment, correctionsSubmitted: true } : undefined,
                history: [{ timestamp: new Date(), userId: user.id, action: HISTORY_ACTIONS.PAYMENT_CORRECTIONS_SUBMITTED, stage: project.stage }],
            };
            await updateProject(updatedProject);

            if (project.id) {
                await addNotification({
                    userRole: 'SM',
                    actorId: user.id,
                    projectId: project.id,
                    message: `Les corrections du dossier de paiement pour "${project.name}" ont été effectuées.`,
                });
            }

            showSuccess("Corrections Soumises", "Les corrections ont été transmises au Service Marché pour resoumission.");
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Échec de la soumission des corrections." });
        } finally {
            setIsLoading(false);
        }
    };

    const selectedProjectMaster = projectMasters.find(pm => pm.id === projectMasterId);

    const pmDirectionAbbr = selectedProjectMaster ? directionAbbrMap.get(selectedProjectMaster.directionId) : '';
    const pmDivisionAbbr = selectedProjectMaster ? divisionAbbrMap.get(selectedProjectMaster.divisionId) : '';

    const isFormSubmittable = !!title && !!budget && !!launchDate;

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
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className={`grid w-full grid-cols-2 ${canViewHistory ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
                <TabsTrigger value="actions">Actions Contextuelles</TabsTrigger>
                <TabsTrigger value="dao">Détails du DAO</TabsTrigger>
                <TabsTrigger value="timeline">Échéancier</TabsTrigger>
                {canViewHistory && <TabsTrigger value="history">Historique</TabsTrigger>}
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
                                        <Label>Projet associé *</Label>
                                        <Select value={projectMasterId} onValueChange={handleProjectMasterChange} disabled={isLoading}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Sélectionner un projet parent" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {projectMasters.map((pm) => (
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

                                {/* Lots Section - replaces single budget input */}
                                <LotSection
                                    lots={lots}
                                    onLotsChange={setLots}
                                    disabled={isLoading}
                                />

                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Priorité</Label>
                                        <Select value={priority} onValueChange={(v) => setPriority(v as Priority)} disabled={isLoading}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Priorité" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Faible">Faible</SelectItem>
                                                <SelectItem value="Moyenne">Moyenne</SelectItem>
                                                <SelectItem value="Élevée">Élevée</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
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
                                                <Calendar
                                                    mode="single"
                                                    selected={launchDate}
                                                    onSelect={(d) => {
                                                        if (d) {
                                                            setLaunchDate(d);
                                                        }
                                                        setIsLaunchDatePickerOpen(false);
                                                    }}
                                                    initialFocus
                                                />
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                </div>

                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Nature des travaux</Label>
                                        <Select value={nature} onValueChange={(v) => setNature(v as Nature)} disabled={isLoading}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Nature" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Services">Services</SelectItem>
                                                <SelectItem value="Travaux">Travaux</SelectItem>
                                                <SelectItem value="Fournitures">Fournitures</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Mode passation</Label>
                                        <Select value={passationMode} onValueChange={(v) => setPassationMode(v as PassationMode)} disabled={isLoading}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Mode" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="AO">AO</SelectItem>
                                                <SelectItem value="BC">BC</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="description">Description détaillée</Label>
                                    <Textarea id="description" placeholder="Une brève description du projet et de ses objectifs." value={description} onChange={(e) => setDescription(e.target.value)} disabled={isLoading} />
                                </div>

                                <EditableDaoDocuments
                                    project={project}
                                    user={user}
                                    canEdit={true}
                                    title="Documents du DAO"
                                    onDocumentsChange={(docs) => setDocuments(docs)}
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
                                                    <Calendar disabled={actionDateDisabled(lastActionDate)}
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
                                                <Button onClick={() => actionDate && handleSubmitForValidation(actionDate)} disabled={!actionDate || isLoading}>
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
                                <div className="bg-blue-50/50 border border-blue-200 rounded-lg p-4 flex items-start gap-4 mb-4">
                                    <div className="p-2 bg-blue-100 rounded-full flex-shrink-0">
                                        <FileText className="h-5 w-5 text-blue-600" />
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-semibold text-blue-900 text-sm">Gestion des Documents</h4>
                                        <p className="text-xs text-blue-700 mt-1">Vous pouvez consulter ou ajouter des documents avant de signer.</p>
                                    </div>
                                    <Button size="sm" variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800" onClick={() => setActiveTab('dao')}>
                                        Gérer les documents
                                    </Button>
                                </div>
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
                                            <Dialog onOpenChange={(open) => handleDialogOpen(open)}>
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
                                                            Vérifiez la date avant de signer.
                                                        </DialogDescription>
                                                    </DialogHeader>
                                                    <div className="space-y-4 py-4">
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
                                                                    <Calendar disabled={actionDateDisabled(lastActionDate)} mode="single" selected={actionDate} onSelect={(d) => { if (d) setActionDate(d); setIsActionDatePickerOpen(false); }} initialFocus />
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
                                                            <Button onClick={() => actionDate && handleSignContract(actionDate, market.id)} disabled={!actionDate || isLoading}>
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
                                <div className="bg-blue-50/50 border border-blue-200 rounded-lg p-4 flex items-start gap-4 mb-4">
                                    <div className="p-2 bg-blue-100 rounded-full flex-shrink-0">
                                        <FileText className="h-5 w-5 text-blue-600" />
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-semibold text-blue-900 text-sm">Gestion des Documents</h4>
                                        <p className="text-xs text-blue-700 mt-1">Vous pouvez consulter ou ajouter des documents relatifs à l'exécution.</p>
                                    </div>
                                    <Button size="sm" variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800" onClick={() => setActiveTab('dao')}>
                                        Gérer les documents
                                    </Button>
                                </div>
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
                                {project.stage === PROJECT_STAGES.CLOSED && (isClosedUnsuccessful(project.history) ? (
                                    <Alert variant="default" className="bg-amber-50 border-amber-200">
                                        <AlertTitle>Appel d'offres infructueux</AlertTitle>
                                        <AlertDescription>Le dossier est clôturé sans attribution. Ses documents et son historique sont conservés.</AlertDescription>
                                    </Alert>
                                ) : (
                                    <Alert variant="default" className="bg-green-50 border-green-200">
                                        <AlertTitle>Projet Clôturé</AlertTitle>
                                        <AlertDescription>Ce projet est terminé et archivé.</AlertDescription>
                                    </Alert>
                                ))}
                            </CardContent>
                        </Card>
                    )}

                    {!isElaboration && !isContracting && !isExecutionPhase && (
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-center py-8">
                                    <div className="flex flex-col items-center justify-center space-y-2">
                                        <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
                                            <Check className="h-6 w-6 text-muted-foreground" />
                                        </div>
                                        <p className="text-lg font-medium">Aucune action requise</p>
                                        <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </TabsContent>
            <TabsContent value="dao" className="mt-4">
                <DaoDetails project={project} user={user} canEditDocuments={isElaboration || isContracting || isExecutionPhase} />
            </TabsContent>
            <TabsContent value="timeline" className="mt-4">
                <ProvisionalTimeline project={project} />
            </TabsContent>
            {canViewHistory && (
                <TabsContent value="history" className="mt-4">
                    <HistoryLog history={project.history} markets={project.markets} />
                </TabsContent>
            )}
        </Tabs>
    );
}
