'use client';

import type { Project, User, Document, ProjectStage, Priority, Nature, PassationMode } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ConfirmStep, useConfirmStep } from '@/components/shared/confirm-step';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  FileSignature,
  Send,
  Save,
  Check,
  Users,
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useFormDraft } from '@/hooks/use-form-draft';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes-warning';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { reviveDate } from '@/lib/form-drafts';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useProjectMasterOptions } from '@/stores/project-master-store';
import { completePreviousStage } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { NoActionPanel } from './no-action-panel';
import { ActionPanel, ReturnedRemarks } from './action-panel';
import { responseDetails } from '@/lib/remark-responses';
import { awaitsStSignature } from '@/lib/task-inbox';
import { DaoDetails } from './dao-details';
import { DaoDocumentsTab } from './dao-documents-tab';
import { HistoryLog } from '@/components/shared/history-log';
import { Reference } from '@/components/shared/dao-table-cells';
import { ProvisionalTimeline } from './provisional-timeline';
import { PROJECT_STAGES, HISTORY_ACTIONS, isClosedUnsuccessful, CE_FULL_NAME } from '@/lib/organization';
import { toApiDate, parseApiDate } from '@/lib/formatDateTime';
import { DaoFormFields } from '@/app/dao/new/components/dao-form-fields';
import { amountToFormText, getDaoFormErrors, toModelLots, type FormLot } from '@/lib/dao-form';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { logger } from '@/lib/logger';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDaoReviews } from '@/hooks/use-dao-reviews';
import { submitBlockedByReviews } from '@/lib/document-review';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
// import { useDocumentValidation } from '@/hooks/useDocumentValidation'; // Disabled — validation feature turned off
import { checkPhaseGating, gateBlockedReason, getPhaseGatingWarningMessage } from '@/lib/phase-gating';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { DecisionDialog } from '@/components/ui/decision-dialog';
import { formatMAD } from '@/lib/format-amount';

interface StDaoViewProps {
  project: Project;
  user: User;
}

export default function StDaoView({ project: initialProject, user }: StDaoViewProps) {
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const { updateProject } = useProjectStore();
  const { projectMasters } = useProjectMasterOptions();
  const { addNotification } = useNotificationStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  // perf/adr/0002 step 3: the page passes the project it just fetched
  const project = initialProject;

  const directionAbbr = directionAbbrMap.get(project.directionId) || '—';
  const divisionAbbr = divisionAbbrMap.get(project.divisionId) || '—';

  const isElaboration = project.stage === PROJECT_STAGES.ELABORATION;

  // Get markets that need ST signature (CONTRACTING stage, not signed by ST)
  // Same rule as the inbox and the tab's "à vous" dot (the ST may sign before the holder's signature is recorded)
  const pendingSignatureMarkets = project.markets?.filter(awaitsStSignature) || [];
  const isContracting = pendingSignatureMarkets.length > 0;

  const isExecutionPhase = project.stage
    ? [
        PROJECT_STAGES.EXECUTION,
        PROJECT_STAGES.RECEPTION,
        PROJECT_STAGES.LIQUIDATION,
        PROJECT_STAGES.CLOSED as ProjectStage,
      ].includes(project.stage)
    : false;
  const isPaymentRejected = project.payment?.status === 'Rejeté par SOR' || project.payment?.status === 'Rejeté par TP';

  const revisions = project.dao.revisions?.filter(r => r.from === 'SM') || [];
  const [isLoading, setIsLoading] = useState(false);
  const [title, setTitle] = useState(project.name ?? '');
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
        // written the French way ("1250000,5"), as the user types it; parseAmount reads it back
        estimatedBudget: amountToFormText(lot.estimatedBudget || 0),
      }));
    }
    // Default: single lot with current budget
    return [
      {
        lotNumber: '1',
        title: '',
        description: '',
        estimatedBudget: project.dao.estimatedBudget ? amountToFormText(project.dao.estimatedBudget) : '',
      },
    ];
  };
  const [lots, setLots] = useState<FormLot[]>(initializeLots);
  const [projectMasterId, setProjectMasterId] = useState<string | undefined>(project.projectMasterId);
  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory
    ? ['actions', 'documents', 'dao', 'timeline', 'history']
    : ['actions', 'documents', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);

  // Document consultation hook (must be at top level)
  const { getConsultedIds, loaded: readsLoaded } = useDocumentConsultation(project.id || '');
  // const { getAllValidations } = useDocumentValidation(project.id || ''); // Disabled — validation feature turned off

  const [comments, setComments] = useState('');
  // Dialogs that stay open until their save has succeeded (and so keep what was typed after a failure)
  const [terminationOpen, setTerminationOpen] = useState(false);
  const [commissionOpen, setCommissionOpen] = useState(false);
  const [receptionOpen, setReceptionOpen] = useState(false);
  const commissionStep = useConfirmStep();
  const receptionStep = useConfirmStep();
  // The draft button's own spinner: the shared isLoading also runs during the other actions
  const [savingDraft, setSavingDraft] = useState(false);
  const [receptionStatus, setReceptionStatus] = useState<'Validé' | 'Non validé'>('Validé');
  const [commissionMembers, setCommissionMembers] = useState<{ firstName: string; lastName: string }[]>([
    { firstName: '', lastName: '' },
  ]);

  const [initialState, setInitialState] = useState({
    title: project.name,
    description: project.dao.description,
    budget: String(project.dao.estimatedBudget),
    // the same reading as the launchDate state, or the form looked modified as soon as it opened
    launchDate: parseApiDate(project.dao.expectedLaunchDate) ?? undefined,
    priority: project.dao.priority || 'Moyenne',
    nature: project.dao.nature || 'Services',
    passationMode: project.dao.passationMode || 'AO',
    documents: project.dao.documents || [],
    lots: initializeLots(),
    projectMasterId: project.projectMasterId,
  });
  const [isDirty, setIsDirty] = useState(false);
  // Closing or reloading the tab with unsaved field changes asks first
  useUnsavedChangesWarning(isDirty);

  // Local draft of the elaboration form, per dossier, offered back if the page is reopened before saving
  const elaborationDraft = useFormDraft({
    formId: `dao-edit:${project.id}`,
    value: { title, description, budget, launchDate, priority, nature, passationMode, lots, projectMasterId },
    enabled: isElaboration,
  });
  const restoreElaborationDraft = (d: NonNullable<typeof elaborationDraft.pending>['value']) => {
    setTitle(d.title ?? '');
    setDescription(d.description ?? '');
    setBudget(d.budget ?? '');
    setLaunchDate(reviveDate(d.launchDate));
    if (d.priority) setPriority(d.priority);
    if (d.nature) setNature(d.nature);
    if (d.passationMode) setPassationMode(d.passationMode);
    if (Array.isArray(d.lots) && d.lots.length) setLots(d.lots);
    setProjectMasterId(d.projectMasterId);
  };

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // Get the latest revision safely (sorted by date)
  const latestSmRevision =
    revisions.length > 0
      ? [...revisions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
      : null;
  const returnedForCorrections = latestSmRevision !== null && latestSmRevision.treated === false;
  // When the SM returned the DAO after the CE's own remarks, those remarks are still open (the SM marks them treated
  // only when it transmits to the CE again): the ST sees them too, in the CE's words, not only the SM's summary
  const relayedCeRemarks = useMemo(() => {
    if (!returnedForCorrections || !latestSmRevision) return [];
    const returnedAt = new Date(latestSmRevision.date).getTime();
    return (project.dao.revisions ?? [])
      .filter(r => r.from === 'CE' && r.treated === false && new Date(r.date).getTime() <= returnedAt)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [project.dao.revisions, returnedForCorrections, latestSmRevision]);

  useEffect(() => {
    const checkDirty = () => {
      const isLaunchDateSame =
        launchDate && initialState.launchDate
          ? launchDate.getTime() === initialState.launchDate.getTime()
          : launchDate === initialState.launchDate;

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

  // A project's priority, nature, mode and launch date are taken over when it is chosen, but only the values the
  // project actually has (no reset to defaults), and the user is told which fields changed
  const handleProjectMasterChange = (newPmId: string) => {
    setProjectMasterId(newPmId);
    const pm = projectMasters.find(p => String(p.id) === String(newPmId));
    if (!pm) return;
    const changed: string[] = [];
    if (pm.priority && pm.priority !== priority) {
      setPriority(pm.priority as Priority);
      changed.push('priorité');
    }
    if (pm.nature && pm.nature !== nature) {
      setNature(pm.nature as Nature);
      changed.push('nature');
    }
    if (pm.passationMode && pm.passationMode !== passationMode) {
      setPassationMode(pm.passationMode as PassationMode);
      changed.push('mode de passation');
    }
    const pmLaunch = pm.expectedLaunchDate ? (parseApiDate(pm.expectedLaunchDate) ?? undefined) : undefined;
    if (pmLaunch && pmLaunch.getTime() !== launchDate?.getTime()) {
      setLaunchDate(pmLaunch);
      changed.push('date de lancement');
    }
    if (changed.length > 0) {
      toast({
        title: 'Champs repris du projet',
        description: `${changed.join(', ')} : valeurs de « ${pm.title} ». Vous pouvez les modifier.`,
      });
    }
  };

  // The "Projet associé" list can be long: it is searchable (SearchableSelect)
  const projectMasterOptions = useMemo(
    () => projectMasters.map(pm => ({ value: String(pm.id), label: pm.title })),
    [projectMasters]
  );

  // Errors of the elaboration form: the same rules as "Créer un DAO" (and as the API), shown after a failed save
  const elaborationValues = { title, description, lots, projectMasterId, launchDate, priority, nature, passationMode };
  const elaborationErrors = getDaoFormErrors(elaborationValues);
  const [showElaborationErrors, setShowElaborationErrors] = useState(false);
  const visibleElaborationErrors = showElaborationErrors ? elaborationErrors : {};
  const elaborationSummaryRef = useRef<HTMLDivElement>(null);
  const checkElaboration = () => {
    if (Object.keys(elaborationErrors).length === 0) return true;
    setShowElaborationErrors(true);
    focusErrorSummary(elaborationSummaryRef);
    return false;
  };

  const handleSaveDraft = async () => {
    // a draft is saved to the server too: an empty title or a lot without amount used to be stored as is
    if (!checkElaboration()) return;
    setIsLoading(true);
    try {
      const modelLots = toModelLots(lots);

      const updatedProjectData: Project = {
        ...project,
        dao: {
          ...project.dao,
          title: title.trim(),
          description: description.trim(),
          priority,
          nature,
          passationMode,
          expectedLaunchDate: toApiDate(launchDate),
          documents,
          lots: modelLots,
        },
        projectMasterId,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(new Date()),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_DRAFT_SAVED,
            stage: project.stage,
          },
        ],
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

      elaborationDraft.clear();
      showSuccess(
        'Brouillon enregistré',
        'Vos modifications sont enregistrées sur le serveur. Le DAO reste à soumettre au Service Marché.'
      );
    } catch (error) {
      handleApiError(error, 'enregistrement du brouillon');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitForValidation = async (submissionDate: Date, response?: string): Promise<boolean> => {
    // The fields are checked on the page, with the error summary (it used to be two toasts per error)
    if (!checkElaboration()) return false;

    // Check document requirements and consultation
    // Validation map disabled — validation feature turned off
    const gatingCheck = checkPhaseGating(documents, PROJECT_STAGES.ELABORATION, getConsultedIds(), undefined, user.id);
    if (!gatingCheck.canAdvance) {
      toast({
        title: 'Avertissement',
        description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.ELABORATION),
        duration: 10000,
      });
      return false;
    }

    setIsLoading(true);
    try {
      // (not marked clean here: if the submission fails the changes are still unsaved)
      const modelLots = toModelLots(lots);

      // Mark the latest untreated revision as treated (sorted by date)
      const updatedRevisions = [...(project.dao.revisions || [])];
      const sortedRevisions = [...updatedRevisions].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      const latestUntreated = sortedRevisions.find(r => r.treated === false);
      if (latestUntreated) {
        const indexToUpdate = updatedRevisions.findIndex(
          r => r.date === latestUntreated.date && r.userId === latestUntreated.userId
        );
        if (indexToUpdate >= 0) {
          updatedRevisions[indexToUpdate] = { ...updatedRevisions[indexToUpdate], treated: true };
        }
      }

      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          title: title.trim(),
          stage: PROJECT_STAGES.EXAMEN_SM,
          description: description.trim(),
          priority,
          nature,
          passationMode,
          expectedLaunchDate: toApiDate(launchDate),
          documents,
          lots: modelLots,
          revisions: updatedRevisions,
        },
        projectMasterId,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_SUBMITTED_SM,
            // What the ST changed after a return, shown to the Service Marché with the dossier
            ...(returnedForCorrections && responseDetails(response) ? { details: responseDetails(response) } : {}),
            stage: PROJECT_STAGES.EXAMEN_SM,
          },
        ],
      };
      await updateProject(updatedProject);

      elaborationDraft.clear();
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

      showSuccess(
        'DAO soumis au Service Marché',
        'Le Service Marché va le vérifier, puis le transmettre au Contrôle d’État ou vous le retourner avec ses remarques.'
      );
      return true;
    } catch (error) {
      handleApiError(error, 'soumission du projet pour validation');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignContract = async (submissionDate: Date, marketId?: string): Promise<boolean> => {
    const targetMarket = project.markets?.find(m => m.id === marketId);
    if (!targetMarket?.contract) return false;

    setIsLoading(true);
    try {
      // Update the specific market's contract (reference is assigned in SM's handleHolderSignature)
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId) {
          return {
            ...m,
            contract: m.contract ? { ...m.contract, signedByST: true } : undefined,
          };
        }
        return m;
      });

      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.CONTRACT_SIGNED_ST}`,
            stage: targetMarket.stage,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);

      showSuccess(
        'Signature technique enregistrée',
        `Marché ${targetMarket.reference} : le Service Marché doit maintenant l’approuver, puis le Service Budget engager la dépense.`
      );
      return true;
    } catch (error) {
      handleApiError(error, 'signature du contrat');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestSuspension = async () => {
    setIsLoading(true);
    try {
      const updatedProject: Project = {
        ...project,
        execution: project.execution
          ? { ...project.execution, stopOrder: { requestedBy: user.id, requestDate: new Date() } }
          : undefined,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(new Date()),
            userId: user.id,
            action: HISTORY_ACTIONS.EXECUTION_SUSPENSION_REQUEST,
            stage: PROJECT_STAGES.EXECUTION,
          },
        ],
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
      showSuccess('Suspension demandée', 'La demande a été transmise au Service Marché.');
    } catch (error) {
      handleApiError(error, 'demande de suspension');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestTermination = async (reason: string) => {
    setIsLoading(true);
    try {
      const updatedProject: Project = {
        ...project,
        execution: project.execution
          ? {
              ...project.execution,
              status: 'Résiliation demandée',
              termination: { requestedBy: user.id, requestDate: new Date(), reason },
            }
          : undefined,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(new Date()),
            userId: user.id,
            action: HISTORY_ACTIONS.EXECUTION_TERMINATION_REQUEST,
            details: reason,
            stage: PROJECT_STAGES.EXECUTION,
          },
        ],
      };
      await updateProject(updatedProject);
      showSuccess('Résiliation demandée', 'La demande a été transmise au Service Marché.');
    } catch (error) {
      handleApiError(error, 'demande de résiliation');
      return false;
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
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.RECEPTION_REQUESTED,
            stage: PROJECT_STAGES.RECEPTION,
          },
        ],
      };
      await updateProject(updatedProject);
      showSuccess('Réception demandée', 'Le processus de réception a été initié.');
    } catch (error) {
      handleApiError(error, 'demande de réception');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const completeMembers = commissionMembers.filter(m => m.firstName && m.lastName);
  // a line left empty is not worth a word; a half-filled one is a name that would be lost
  const incompleteMembers = commissionMembers.filter(m => !m.firstName !== !m.lastName).length;

  const handleDesignateCommission = async () => {
    const members = completeMembers.map(m => `${m.firstName} ${m.lastName}`);
    if (members.length === 0) {
      const errorDetails = handleApiError(
        new Error('Veuillez ajouter au moins un membre valide.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      return false;
    }

    setIsLoading(true);
    try {
      const membersString = members.join(', ');
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution!, receptionCommission: { members: members, date: new Date() } },
        history: [
          {
            timestamp: new Date(),
            userId: user.id,
            action: HISTORY_ACTIONS.RECEPTION_COMMISSION_DESIGNATED,
            details: `Membres: ${membersString}`,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);
      showSuccess('Commission désignée', 'La commission de réception a été enregistrée.');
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
      const errorDetails = handleApiError(
        new Error('Les remarques sont obligatoires si la réception n’est pas validée.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      return false;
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
        execution: project.execution
          ? {
              ...project.execution,
              status: executionStatus,
              receptionReport: { status: receptionStatus, remarks: comments, date: actionDate },
              invoice: { ...(project.execution?.invoice || {}), date: new Date(), url: '#' }, // Simulate invoice submission
            }
          : undefined,
        history: [
          ...newHistory,
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: historyAction,
            details: comments,
            stage: newStage,
          },
        ],
      };

      await updateProject(updatedProject);

      showSuccess('Réception traitée', `Le rapport de réception a été enregistré comme: ${receptionStatus}`);
      return true;
    } catch (error) {
      handleApiError(error, 'traitement de la réception');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleCertifyInvoice = async () => {
    setIsLoading(true);
    try {
      const updatedProject: Project = {
        ...project,
        execution: project.execution?.invoice
          ? { ...project.execution, invoice: { ...project.execution.invoice, isCertified: true } }
          : project.execution,
        history: [
          { timestamp: new Date(), userId: user.id, action: HISTORY_ACTIONS.INVOICE_CERTIFIED, stage: project.stage },
        ],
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

      showSuccess('Facture certifiée', 'La facture est prête pour le processus de paiement.');
    } catch (error) {
      logger.error('Invoice certification failed', error);
      toast({ variant: 'destructive', title: 'Erreur', description: 'Échec de la certification de la facture.' });
      return false;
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
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DEFINITIVE_RECEPTION,
            stage: PROJECT_STAGES.CLOSED,
          },
        ],
      };
      await updateProject(updatedProject);

      showSuccess('Projet clôturé', 'La réception définitive a été prononcée.');
    } catch (error) {
      logger.error('Project closing failed', error);
      toast({ variant: 'destructive', title: 'Erreur', description: 'Échec de la clôture du projet.' });
      return false;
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
        history: [
          {
            timestamp: new Date(),
            userId: user.id,
            action: HISTORY_ACTIONS.PAYMENT_CORRECTIONS_SUBMITTED,
            stage: project.stage,
          },
        ],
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

      showSuccess('Corrections soumises', 'Les corrections ont été transmises au Service Marché pour resoumission.');
    } catch (error) {
      logger.error('Payment corrections submission failed', error);
      toast({ variant: 'destructive', title: 'Erreur', description: 'Échec de la soumission des corrections.' });
    } finally {
      setIsLoading(false);
    }
  };

  // per-version reviews (document versions, step 5): every motif and missing piece is answered before resubmitting
  const { reviews, loading: reviewsLoading } = useDaoReviews(
    project.id || '',
    project.stage === PROJECT_STAGES.ELABORATION
  );
  // reads and reviews arrive after the page: until both are known the « Soumettre » stays disabled, with no reason
  // shown, rather than looking available for a moment and then switching off
  const gatesPending = project.stage === PROJECT_STAGES.ELABORATION && (reviewsLoading || !readsLoaded);
  // Why "Soumettre" is disabled: only the documents still to read or add. A field to fix no longer disables the
  // button: clicking it shows the error summary and leads to the field (a disabled button explained nothing).
  const submitBlockedReason =
    gateBlockedReason(
      // computed on every render, so guard against a documents value that isn't a list yet
      checkPhaseGating(
        Array.isArray(documents) ? documents : [],
        PROJECT_STAGES.ELABORATION,
        getConsultedIds(),
        undefined,
        user.id
      )
    ) ?? submitBlockedByReviews(reviews);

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
      <DaoTabsList tabs={tabs} project={project} user={user} />
      <DaoTabPanel value="actions">
        <div className="space-y-6">
          {isElaboration && (
            <ActionPanel
              kind={returnedForCorrections ? 'correction' : 'action'}
              title={returnedForCorrections ? 'Corriger le DAO retourné' : 'Compléter et soumettre le DAO'}
              instruction={
                returnedForCorrections
                  ? 'Traitez les remarques ci-dessous dans le formulaire et les documents, puis soumettez à nouveau.'
                  : 'Renseignez les informations et joignez les documents requis, puis soumettez le DAO au Service Marché. Vous pouvez enregistrer un brouillon à tout moment.'
              }
              outcomes={[
                {
                  when: 'Quand vous soumettez',
                  then: 'le Service Marché valide le DAO, puis le Contrôleur d’État et le Service Budget l’examinent. S’il vous est retourné, vous en êtes notifié.',
                },
              ]}
              blockedReason={gatesPending ? null : submitBlockedReason}
              blockedId="st-submit-blocked"
              stickyActions
              actions={
                <>
                  <Button
                    variant="outline"
                    className="sm:mr-auto"
                    onClick={async () => {
                      setSavingDraft(true);
                      try {
                        await handleSaveDraft();
                      } finally {
                        setSavingDraft(false);
                      }
                    }}
                    disabled={isLoading || !isDirty}
                    loading={savingDraft}
                  >
                    <Save aria-hidden="true" />
                    Enregistrer le brouillon
                  </Button>
                  <ActionDialogWithDate
                    triggerButton={
                      <Button
                        disabled={gatesPending || !!submitBlockedReason || isLoading}
                        aria-describedby={submitBlockedReason && !gatesPending ? 'st-submit-blocked' : undefined}
                        // fields to fix: show them instead of opening the confirmation
                        onClick={event => {
                          if (!checkElaboration()) event.preventDefault();
                        }}
                      >
                        <Send aria-hidden="true" />
                        Soumettre pour validation
                      </Button>
                    }
                    title="Soumettre le DAO au Service Marché ?"
                    description="Le DAO, avec vos dernières modifications, sera soumis au Service Marché pour validation."
                    // After a return, the ST can say what it changed: the Service Marché reads it with the dossier
                    comment={
                      returnedForCorrections
                        ? {
                            label: 'Réponse aux remarques (facultatif)',
                            hint: 'Indiquez ce que vous avez corrigé : le Service Marché le lira avant de revérifier le DAO.',
                            placeholder: 'CPS article 12 reformulé, estimation du lot 2 mise à jour…',
                          }
                        : undefined
                    }
                    draftId={returnedForCorrections ? `st-response:${project.id}` : undefined}
                    onConfirm={(date, comment) => handleSubmitForValidation(date, comment)}
                    lastActionDate={lastActionDate}
                    confirmButtonText="Soumettre au Service Marché"
                  />
                </>
              }
            >
              {returnedForCorrections && latestSmRevision && (
                <ReturnedRemarks
                  from="du Service Marché"
                  date={latestSmRevision.date}
                  comment={latestSmRevision.comment}
                />
              )}
              {relayedCeRemarks.map(remark => (
                <ReturnedRemarks
                  key={`${remark.userId}:${String(remark.date)}`}
                  from={`du ${CE_FULL_NAME}, transmises par le Service Marché`}
                  date={remark.date}
                  comment={remark.comment}
                />
              ))}
              <DraftRestoreBanner draft={elaborationDraft} onRestore={restoreElaborationDraft} />
              <DraftSavedStatus savedAt={elaborationDraft.savedAt} />
              <ErrorSummary ref={elaborationSummaryRef} errors={visibleElaborationErrors} />
              <div className="space-y-6">
                <DaoFormFields
                  values={elaborationValues}
                  setTitle={setTitle}
                  setDescription={setDescription}
                  setLots={setLots}
                  setLaunchDate={setLaunchDate}
                  setPriority={setPriority}
                  setNature={setNature}
                  setPassationMode={setPassationMode}
                  onProjectMasterChange={handleProjectMasterChange}
                  projectMasterOptions={projectMasterOptions}
                  directionAbbr={directionAbbr}
                  divisionAbbr={divisionAbbr}
                  errors={visibleElaborationErrors}
                  disabled={isLoading}
                />

                <EditableDaoDocuments
                  project={project}
                  user={user}
                  canEdit={true}
                  title="Documents du DAO"
                  onDocumentsChange={docs => setDocuments(docs)}
                />
              </div>
            </ActionPanel>
          )}

          {isContracting && (
            <ActionPanel
              title={
                pendingSignatureMarkets.length > 1
                  ? `Signer ${pendingSignatureMarkets.length} marchés (signature technique)`
                  : 'Signer le marché (signature technique)'
              }
              instruction="Vérifiez pour chaque marché les lots, les attributaires et le montant, puis signez-le."
              onOpenDocuments={() => setActiveTab('documents')}
              outcomes={[
                {
                  when: 'Après votre signature',
                  then: 'le Service Marché approuve le marché, puis le Service Budget engage son budget.',
                },
              ]}
            >
              <ul className="space-y-3" aria-label="Marchés à signer">
                {pendingSignatureMarkets.map((market, index) => {
                  const marketLots = market.lots || [];
                  const totalAwarded = marketLots.reduce((sum, lot) => {
                    const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                    return sum + (typeof bid?.amount === 'number' ? bid.amount : 0);
                  }, 0);
                  const lotTitles =
                    marketLots
                      .map(l => l.title)
                      .filter(Boolean)
                      .join(', ') || '—';
                  const awardedLine =
                    marketLots
                      .map(lot => {
                        const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                        const amount = typeof bid?.amount === 'number' ? `${formatMAD(bid.amount)}` : '—';
                        return `Lot ${lot.lotNumber} : ${bid?.companyName || '—'}${amount !== '—' ? ` (${amount})` : ''}`;
                      })
                      .join(' • ') || '—';

                  return (
                    <li
                      key={market.id || market.reference}
                      className="flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-semibold">
                          <Reference value={market.reference} />
                        </p>
                        <p className="break-words text-sm text-muted-foreground">Lots : {lotTitles}</p>
                        <p className="break-words text-sm">
                          <span className="text-muted-foreground">Attributaires : </span>
                          {awardedLine}
                        </p>
                        <p className="text-sm">
                          <span className="text-muted-foreground">Montant attribué : </span>
                          <span className="font-semibold tabular-nums">
                            {totalAwarded > 0 ? formatMAD(totalAwarded) : '—'}
                          </span>
                        </p>
                        {!market.contract?.signedByHolder && (
                          <p className="text-xs text-muted-foreground">
                            La signature du titulaire n’est pas encore enregistrée par le Service Marché.
                          </p>
                        )}
                      </div>
                      <ActionDialogWithDate
                        triggerButton={
                          <Button size="sm" variant={index === 0 ? 'default' : 'outline'} className="shrink-0">
                            <FileSignature aria-hidden="true" />
                            Signer
                          </Button>
                        }
                        title={`Signer le marché ${market.reference || 'Nouveau marché'} ?`}
                        description="Vérifiez le récapitulatif et la date avant de signer."
                        onConfirm={date => handleSignContract(date, market.id)}
                        lastActionDate={lastActionDate}
                        confirmButtonText="Signer le marché"
                      >
                        <dl className="grid gap-x-4 gap-y-1 rounded-md bg-muted-subtle p-3 text-sm sm:grid-cols-[auto_1fr]">
                          <dt className="text-muted-foreground">Lots</dt>
                          <dd className="min-w-0 break-words">{lotTitles}</dd>
                          <dt className="text-muted-foreground">Attributaires</dt>
                          <dd className="min-w-0 break-words">{awardedLine}</dd>
                          <dt className="text-muted-foreground">Montant attribué</dt>
                          <dd className="font-semibold tabular-nums">
                            {totalAwarded > 0 ? formatMAD(totalAwarded) : '—'}
                          </dd>
                        </dl>
                      </ActionDialogWithDate>
                    </li>
                  );
                })}
              </ul>
            </ActionPanel>
          )}

          {isExecutionPhase && (
            <Card>
              <CardHeader>
                <CardTitle>Suivi de l’Exécution et du paiement</CardTitle>
                <CardDescription>Actions relatives à la phase d’exécution et de paiement du projet.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-info-subtle border border-info-border rounded-md p-4 flex items-start gap-4">
                  <div className="p-2 bg-info-subtle rounded-full flex-shrink-0">
                    <FileText className="h-5 w-5 text-info" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-info-text text-sm">Gestion des documents</h4>
                    <p className="text-xs text-info-text mt-1">
                      Vous pouvez consulter ou ajouter des documents relatifs à l’exécution.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-info-border text-info-text hover:bg-info-subtle hover:text-info-text"
                    onClick={() => setActiveTab('documents')}
                  >
                    Gérer les documents
                  </Button>
                </div>
                {isPaymentRejected && !project.payment?.correctionsSubmitted && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Dossier de paiement rejeté</AlertTitle>
                    <AlertDescription>
                      Le dossier de paiement a été rejeté. Veuillez fournir les corrections nécessaires.
                      {project.payment?.sorRemarks && (
                        <p className="mt-2 font-semibold">Remarques SOR: {project.payment.sorRemarks}</p>
                      )}
                      {project.payment?.tpRemarks && (
                        <p className="mt-2 font-semibold">Remarques TP: {project.payment.tpRemarks}</p>
                      )}
                    </AlertDescription>
                  </Alert>
                )}
                {isPaymentRejected && !project.payment?.correctionsSubmitted && (
                  <div>
                    <Button className="w-full" loading={isLoading} onClick={handlePaymentCorrections}>
                      Soumettre les corrections
                    </Button>
                  </div>
                )}
                {isPaymentRejected && project.payment?.correctionsSubmitted && (
                  <Alert>
                    <Check className="h-4 w-4" />
                    <AlertTitle>Corrections soumises</AlertTitle>
                    <AlertDescription>
                      Les corrections ont été transmises au Service Marché pour resoumission.
                    </AlertDescription>
                  </Alert>
                )}
                {/* The confirm buttons below wait for the save (spinner, dialog kept open) and name their action.
                    The buttons that open them are only disabled while another action runs. */}
                <div className="flex flex-wrap items-center gap-4">
                  {project.stage === PROJECT_STAGES.EXECUTION && (
                    <>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button disabled={!!project.execution?.stopOrder?.requestedBy || isLoading} variant="outline">
                            Demander la suspension
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Demander la suspension de l’exécution ?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Une demande sera envoyée au Service Marché pour émettre un ordre d’arrêt.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Annuler</AlertDialogCancel>
                            <AlertDialogAction variant="warning" onClick={handleRequestSuspension}>
                              Demander la suspension
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button disabled={project.execution?.status === 'Suspendu' || isLoading}>
                            Demander la réception des prestations
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Demander la réception ?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Le projet passera à l’étape « Réception » et une commission devra être désignée pour
                              valider les prestations du fournisseur.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Annuler</AlertDialogCancel>
                            <AlertDialogAction onClick={handleRequestReception}>
                              Demander la réception
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      <Button
                        variant="outline"
                        className="text-destructive"
                        disabled={isLoading}
                        onClick={() => setTerminationOpen(true)}
                      >
                        Demander la résiliation
                      </Button>
                      <DecisionDialog
                        open={terminationOpen}
                        onOpenChange={setTerminationOpen}
                        title="Demander la résiliation du contrat ?"
                        description="La demande et ses motifs seront examinés par le Service Marché."
                        confirmLabel="Demander la résiliation"
                        tone="destructive"
                        comment={{
                          label: 'Motifs de la demande',
                          placeholder: 'Motifs de la demande de résiliation…',
                          required: true,
                        }}
                        draftId={project.id ? `termination:${project.id}` : undefined}
                        onConfirm={async ({ comment }) => {
                          const recorded = await handleRequestTermination(comment);
                          if (recorded === false) return false;
                          setTerminationOpen(false);
                        }}
                      />
                    </>
                  )}
                  {project.stage === PROJECT_STAGES.RECEPTION && !project.execution?.receptionCommission && (
                    <Dialog
                      open={commissionOpen}
                      onOpenChange={o => {
                        if (isLoading) return; // not while the commission is being saved
                        setCommissionOpen(o);
                        if (!o) {
                          commissionStep.reset();
                          setCommissionMembers([{ firstName: '', lastName: '' }]);
                        }
                      }}
                    >
                      <DialogTrigger asChild>
                        <Button disabled={isLoading}>
                          <Users aria-hidden="true" />
                          Désigner la commission de réception
                        </Button>
                      </DialogTrigger>
                      <DialogContent {...commissionStep.contentProps}>
                        {commissionStep.confirming ? (
                          <ConfirmStep
                            step={commissionStep}
                            title="Désigner cette commission ?"
                            description="Les membres seront officiellement désignés pour la commission de réception."
                            onConfirm={async () => {
                              if (!(await handleDesignateCommission())) return;
                              setCommissionOpen(false);
                              commissionStep.reset();
                              setCommissionMembers([{ firstName: '', lastName: '' }]);
                            }}
                          >
                            <p className="font-medium">
                              {completeMembers.length} membre{completeMembers.length > 1 ? 's' : ''}
                            </p>
                            <ul className="mt-2 list-disc space-y-1 pl-5">
                              {completeMembers.map((m, i) => (
                                <li key={i} className="break-words">
                                  {m.firstName} {m.lastName}
                                </li>
                              ))}
                            </ul>
                            {incompleteMembers > 0 && (
                              <p className="mt-3 text-muted-foreground">
                                {incompleteMembers > 1
                                  ? `${incompleteMembers} lignes incomplètes ne seront pas enregistrées.`
                                  : '1 ligne incomplète ne sera pas enregistrée.'}
                              </p>
                            )}
                          </ConfirmStep>
                        ) : (
                          <>
                            <DialogHeader>
                              <DialogTitle>Désigner la commission</DialogTitle>
                              <DialogDescription>
                                Ajoutez chaque membre avec son prénom et son nom. Les lignes incomplètes sont ignorées.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 py-4 max-h-96 overflow-y-auto pr-2">
                              {commissionMembers.map((member, index) => (
                                <div key={index} className="flex items-end gap-2">
                                  <div className="grid gap-1 flex-1">
                                    <Label htmlFor={`firstName-${index}`}>Prénom</Label>
                                    <Input
                                      id={`firstName-${index}`}
                                      value={member.firstName}
                                      onChange={e => handleMemberChange(index, 'firstName', e.target.value)}
                                    />
                                  </div>
                                  <div className="grid gap-1 flex-1">
                                    <Label htmlFor={`lastName-${index}`}>Nom</Label>
                                    <Input
                                      id={`lastName-${index}`}
                                      value={member.lastName}
                                      onChange={e => handleMemberChange(index, 'lastName', e.target.value)}
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => removeMember(index)}
                                    disabled={commissionMembers.length <= 1}
                                    aria-label={`Retirer le membre ${index + 1}`}
                                    title="Retirer ce membre"
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={addMember}
                              className="mt-2 self-start"
                            >
                              <Plus aria-hidden="true" />
                              Ajouter un membre
                            </Button>
                            <DialogFooter>
                              <DialogClose asChild>
                                <Button variant="outline" disabled={isLoading}>
                                  Annuler
                                </Button>
                              </DialogClose>
                              <Button
                                {...commissionStep.triggerProps}
                                disabled={completeMembers.length === 0 || isLoading}
                              >
                                Enregistrer
                              </Button>
                            </DialogFooter>
                          </>
                        )}
                      </DialogContent>
                    </Dialog>
                  )}
                  {project.stage === PROJECT_STAGES.RECEPTION &&
                    project.execution?.receptionCommission &&
                    !project.execution.receptionReport && (
                      <Dialog
                        open={receptionOpen}
                        onOpenChange={o => {
                          if (isLoading) return; // not while the decision is being saved
                          setReceptionOpen(o);
                          if (!o) {
                            receptionStep.reset();
                            setComments('');
                          }
                        }}
                      >
                        <DialogTrigger asChild>
                          <Button disabled={isLoading}>
                            <Check aria-hidden="true" />
                            Valider ou rejeter la réception
                          </Button>
                        </DialogTrigger>
                        <DialogContent {...receptionStep.contentProps}>
                          {receptionStep.confirming ? (
                            <ConfirmStep
                              step={receptionStep}
                              title="Enregistrer la décision ?"
                              description={
                                receptionStatus === 'Validé'
                                  ? 'Le projet passera à l’étape de Liquidation.'
                                  : 'Des réserves seront notifiées au prestataire.'
                              }
                              variant={receptionStatus === 'Validé' ? 'default' : 'destructive'}
                              onConfirm={async () => {
                                if (!(await handleReception())) return;
                                setReceptionOpen(false);
                                receptionStep.reset();
                                setComments('');
                              }}
                            >
                              <dl className="space-y-3">
                                <div>
                                  <dt className="text-muted-foreground">Décision de la commission</dt>
                                  <dd className="font-medium">{receptionStatus}</dd>
                                </div>
                                {receptionStatus === 'Non validé' && (
                                  <div>
                                    <dt className="text-muted-foreground">Remarques</dt>
                                    <dd className="whitespace-pre-line break-words">{comments}</dd>
                                  </div>
                                )}
                              </dl>
                            </ConfirmStep>
                          ) : (
                            <>
                              <DialogHeader>
                                <DialogTitle>Valider les prestations</DialogTitle>
                                <DialogDescription>
                                  Choisissez la décision de la commission. Les remarques sont obligatoires si la
                                  réception n’est pas validée.
                                </DialogDescription>
                              </DialogHeader>
                              <RadioGroup
                                value={receptionStatus}
                                onValueChange={(value: 'Validé' | 'Non validé') => setReceptionStatus(value)}
                                aria-label="Décision de la commission"
                              >
                                <div className="flex items-center gap-2">
                                  <RadioGroupItem value="Validé" id="r-yes" />
                                  <Label htmlFor="r-yes">Validé</Label>
                                </div>
                                <div className="flex items-center gap-2">
                                  <RadioGroupItem value="Non validé" id="r-no" />
                                  <Label htmlFor="r-no">Non validé (constatation des manquements)</Label>
                                </div>
                              </RadioGroup>
                              {receptionStatus === 'Non validé' && (
                                <>
                                  <Label htmlFor="reception-remarks">Remarques (obligatoires si non validé)</Label>
                                  <Textarea
                                    id="reception-remarks"
                                    value={comments}
                                    onChange={e => setComments(e.target.value)}
                                    placeholder="Constatation des manquements…"
                                    aria-required="true"
                                  />
                                </>
                              )}
                              <DialogFooter>
                                <DialogClose asChild>
                                  <Button variant="outline" disabled={isLoading}>
                                    Annuler
                                  </Button>
                                </DialogClose>
                                <Button
                                  {...receptionStep.triggerProps}
                                  disabled={(receptionStatus === 'Non validé' && !comments) || isLoading}
                                >
                                  Enregistrer
                                </Button>
                              </DialogFooter>
                            </>
                          )}
                        </DialogContent>
                      </Dialog>
                    )}
                  {project.stage === PROJECT_STAGES.LIQUIDATION &&
                    project.execution?.invoice?.url &&
                    !project.execution.invoice.isCertified && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button disabled={isLoading}>
                            <FileCheck2 aria-hidden="true" />
                            Certifier la facture
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Certifier la facture ?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Vous confirmez que les prestations facturées ont été réalisées conformément au contrat. Le
                              dossier sera ensuite préparé pour le paiement.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Annuler</AlertDialogCancel>
                            <AlertDialogAction onClick={handleCertifyInvoice}>Certifier la facture</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  {project.stage === PROJECT_STAGES.LIQUIDATION && project.payment?.status === 'Payé' && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="success" disabled={isLoading}>
                          <ShieldCheck aria-hidden="true" />
                          Prononcer la réception définitive
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Prononcer la réception définitive ?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Cette action clôturera définitivement le projet. Assurez-vous que toutes les obligations
                            contractuelles ont été remplies.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction variant="success" onClick={handleFinalReception}>
                            Prononcer la réception définitive
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
                {project.stage === PROJECT_STAGES.CLOSED &&
                  (isClosedUnsuccessful(project.history) ? (
                    <Alert variant="default" className="bg-warning-subtle border-warning-border">
                      <AlertTitle>Appel d’offres infructueux</AlertTitle>
                      <AlertDescription>
                        Le dossier est clôturé sans attribution. Ses documents et son historique sont conservés.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <Alert variant="default" className="bg-success-subtle border-success-border">
                      <AlertTitle>Projet clôturé</AlertTitle>
                      <AlertDescription>Ce projet est terminé et archivé.</AlertDescription>
                    </Alert>
                  ))}
              </CardContent>
            </Card>
          )}

          {!isElaboration && !isContracting && !isExecutionPhase && (
            <NoActionPanel project={project} user={user} onOpenTab={setActiveTab} />
          )}
        </div>
      </DaoTabPanel>
      <DaoTabPanel value="documents">
        <DaoDocumentsTab project={project} user={user} canEdit={isElaboration || isContracting || isExecutionPhase} />
      </DaoTabPanel>
      <DaoTabPanel value="dao">
        <DaoDetails project={project} user={user} onOpenDocuments={() => setActiveTab('documents')} />
      </DaoTabPanel>
      <DaoTabPanel value="timeline">
        <ProvisionalTimeline project={project} />
      </DaoTabPanel>
      {canViewHistory && (
        <DaoTabPanel value="history">
          <HistoryLog history={project.history} markets={project.markets} lots={project.dao.lots} />
        </DaoTabPanel>
      )}
    </Tabs>
  );
}
