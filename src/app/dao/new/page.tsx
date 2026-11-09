'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useProjectStore } from '@/stores/project-store';
import type { Project, Document, Priority, Nature, PassationMode } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { ToastAction } from '@/components/ui/toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Input } from '@/components/ui/input';
import { AlertCircle, ArrowLeft, CalendarIcon, Save, Send } from 'lucide-react';
import { FieldError, fieldErrorId, invalidFieldClass } from '@/components/ui/field-error';
import { PageHeader } from '@/components/ui/page-header';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import { withAuth } from '@/hooks/withAuth';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { formatDateTime, parseApiDate, toApiDate } from '@/lib/formatDateTime';
import {
  LotSection,
  areLotsValid as checkLotsValid,
  computeTotalBudget,
  getLotErrors,
  type FormLot,
} from './components';
import { checkPhaseGating, getPhaseGatingWarningMessage } from '@/lib/phase-gating';
import { DocumentChecklist } from '@/components/shared/document-checklist';
import { useProjectsDataset } from '@/hooks/use-projects-dataset';
import { useFormDraft } from '@/hooks/use-form-draft';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { reviveDate } from '@/lib/form-drafts';
import { NEW_DAO_PAGE_FRAME } from '@/lib/page-frames';

function NewDaoPage() {
  useProjectsDataset();
  const router = useRouter();
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const { user: currentUser, allUsers } = useAuthStore();
  const addProject = useProjectStore(state => state.addProject);
  const addProjectWithDocuments = useProjectStore(state => state.addProjectWithDocuments);
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const { addNotification } = useNotificationStore();

  // Form state
  const [isLoading, setIsLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Multi-lot state
  const [lots, setLots] = useState<FormLot[]>([{ lotNumber: '1', title: '', description: '', estimatedBudget: '' }]);
  // Computed total budget from all lots
  const totalBudget = useMemo(() => computeTotalBudget(lots), [lots]);
  const [projectMasterId, setProjectMasterId] = useState<string | undefined>();
  const [launchDate, setLaunchDate] = useState<Date>();
  const [priority, setPriority] = useState<Priority>('Moyenne');
  const [nature, setNature] = useState<Nature>('Services');
  const [passationMode, setPassationMode] = useState<PassationMode>('AO');
  const [actionDate, setActionDate] = useState<Date>(new Date());
  const [documents, setDocuments] = useState<Document[]>([]);
  const [documentErrors, setDocumentErrors] = useState<string[]>([]);

  const [isLaunchDatePickerOpen, setIsLaunchDatePickerOpen] = useState(false);
  const [isActionDatePickerOpen, setIsActionDatePickerOpen] = useState(false);

  // Upload progress state
  const [isUploading, setIsUploading] = useState(false);

  // Field errors are shown only after the first save/submit attempt, then update live as the user fixes them.
  const [showErrors, setShowErrors] = useState(false);
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  // Ref to access DocumentUploader methods
  const documentUploaderRef = useRef<DocumentUploaderRef>(null);

  // The "Projet associé" list can be long: it is searchable (SearchableSelect)
  const projectMasterOptions = useMemo(
    () => projectMasters.map(pm => ({ value: String(pm.id), label: pm.title })),
    [projectMasters]
  );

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

  // The project's priority, nature, mode and launch date are taken over, and the user is told which fields changed
  const handleProjectMasterChange = (pmId: string) => {
    setProjectMasterId(pmId === 'none' ? undefined : pmId);
    if (pmId === 'none') return;
    const pm = projectMasters.find(p => p.id === pmId);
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
    const pmLaunch = pm.expectedLaunchDate ? parseApiDate(pm.expectedLaunchDate) ?? undefined : undefined;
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

  // Validate lots before submission
  const lotsValid = useMemo(() => checkLotsValid(lots), [lots]);

  const createProjectBaseData = (): Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'history'> | null => {
    if (!currentUser || !title || !launchDate || !projectMasterId || !directionId || !divisionId || !lotsValid) {
      const errorDetails = handleApiError(
        new Error('Veuillez remplir tous les champs obligatoires (*), y compris les informations de tous les lots.'),
        'validation de formulaire'
      );
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
      return null;
    }

    return {
      projectMasterId: projectMasterId,
      initiatorId: currentUser.id,
      divisionId,
      directionId,
      dao: {
        title: title,
        description: description,
        stage: PROJECT_STAGES.ELABORATION, // Default stage
        priority: priority,
        nature: nature,
        passationMode: passationMode,
        lots: lots.map(lot => ({
          lotNumber: lot.lotNumber,
          title: lot.title,
          description: lot.description,
          estimatedBudget: parseFloat(lot.estimatedBudget) || 0,
        })),
        expectedLaunchDate: toApiDate(launchDate),
        documents: documents,
      },
    };
  };

  const handleSaveDraft = async () => {
    const projectData = createProjectBaseData();
    if (!projectData || !currentUser) return;

    setIsLoading(true);

    // Check if there are documents to upload (moved outside try block for error handling)
    const files = documentUploaderRef.current?.getFileObjects() || [];
    const categories = documentUploaderRef.current?.getDocumentCategories() || [];

    try {
      const newProject: Project = {
        ...projectData,
        history: [
          {
            timestamp: new Date(),
            userId: currentUser.id,
            role: 'ST',
            action: HISTORY_ACTIONS.DAO_DRAFT_SAVED,
            stage: PROJECT_STAGES.ELABORATION,
            actionDate: toApiDate(new Date()),
          },
        ],
      };

      let savedProject: Project | undefined;

      if (files.length > 0) {
        // Use the new method for projects with documents with progress tracking
        setIsUploading(true);
        savedProject = await addProjectWithDocuments(newProject, files, categories as any);
      } else {
        // Use the existing method for projects without documents
        savedProject = await addProject(newProject);
      }

      if (savedProject) {
        // Clear any document upload errors on success
        documentUploaderRef.current?.clearErrors();

        showSuccess(
          'Brouillon enregistré !',
          `Le DAO "${title}" a été sauvegardé. Vous pouvez continuer à le modifier.`
        );
        draft.clear();
        router.push(`/dao/${savedProject.id}`);
      } else {
        const errorDetails = handleApiError(
          new Error('La sauvegarde du brouillon a échoué.'),
          'sauvegarde de brouillon'
        );
        toast({
          variant: 'destructive',
          title: 'Erreur',
          description: errorDetails.userMessage,
        });
      }
    } catch (error) {
      console.error('Error saving draft:', error);

      // Preserve form state and documents on error
      // Form state is automatically preserved since we don't reset the form

      // Use the error handling system to properly localize the error message
      const errorDetails = handleApiError(error, 'sauvegarde de brouillon');

      toast({
        variant: 'destructive',
        title: 'Échec de la sauvegarde',
        description: errorDetails.userMessage,
        action:
          files.length > 0 ? (
            <ToastAction altText="Réessayer le téléversement" onClick={() => handleSaveDraft()}>
              Réessayer
            </ToastAction>
          ) : undefined,
      });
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

    // Enforce Phase Gating to ensure all required documents for ELABORATION are uploaded
    const fakeDocuments: Document[] = categories.map((cat, idx) => ({
      name: files[idx]?.name || `doc-${idx}`,
      category: cat as any,
      url: '',
      size: files[idx]?.size || 0,
    }));

    // Automatically consider author's newly uploaded documents as consulted
    const consultedIds = new Set(fakeDocuments.map(d => d.name));

    const gatingCheck = checkPhaseGating(
      fakeDocuments,
      PROJECT_STAGES.ELABORATION,
      consultedIds,
      new Map(), // No validations yet
      currentUser.id
    );

    if (!gatingCheck.canAdvance) {
      toast({
        title: 'Avertissement',
        description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.ELABORATION),
        duration: 10000,
      });
      setIsLoading(false);
      return;
    }

    try {
      const newProject: Project = {
        ...projectData,
        history: [
          {
            timestamp: new Date(),
            userId: currentUser.id,
            role: 'ST',
            action: HISTORY_ACTIONS.DAO_CREATED,
            stage: PROJECT_STAGES.ELABORATION,
            actionDate: toApiDate(submissionDate), // Use the same date for creation and submission
            endDate: toApiDate(submissionDate),
          },
          {
            timestamp: new Date(),
            userId: currentUser.id,
            role: 'ST',
            action: HISTORY_ACTIONS.DAO_SUBMITTED_SM,
            stage: PROJECT_STAGES.VALIDATION_SM,
            actionDate: toApiDate(submissionDate),
          },
        ],
      };
      newProject.dao.stage = PROJECT_STAGES.VALIDATION_SM;

      let savedProject: Project | undefined;

      if (files.length > 0) {
        // Use the new method for projects with documents with progress tracking
        setIsUploading(true);
        savedProject = await addProjectWithDocuments(newProject, files, categories as any);
      } else {
        // Use the existing method for projects without documents
        savedProject = await addProject(newProject);
      }

      if (savedProject) {
        // Clear any document upload errors on success
        documentUploaderRef.current?.clearErrors();

        await addNotification({
          userRole: 'SM',
          actorId: currentUser.id,
          projectId: savedProject.id!,
          message: `Le DAO "${savedProject.name}" vous a été soumis pour validation.`,
        });

        showSuccess('DAO soumis!', `Le DAO "${title}" a été créé et soumis pour validation.`);
        draft.clear();
        router.push(`/dao/${savedProject.id}`);
      } else {
        const errorDetails = handleApiError(
          new Error('La création et la soumission du DAO ont échoué.'),
          'soumission de DAO'
        );
        toast({
          variant: 'destructive',
          title: 'Erreur',
          description: errorDetails.userMessage,
        });
      }
    } catch (error) {
      console.error('Error creating and submitting DAO:', error);

      // Preserve form state and documents on error
      // Form state is automatically preserved since we don't reset the form

      // Use the error handling system to properly localize the error message
      const errorDetails = handleApiError(error, 'soumission de DAO');

      toast({
        variant: 'destructive',
        title: 'Échec de la soumission',
        description: errorDetails.userMessage,
        action:
          files.length > 0 ? (
            <ToastAction altText="Réessayer la soumission" onClick={() => handleCreateAndSubmit(submissionDate)}>
              Réessayer
            </ToastAction>
          ) : undefined,
      });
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

  const isFormSubmittable = !!projectMasterId && !!title && !!launchDate && lotsValid;
  const isFormDisabled = isLoading || isUploading;

  // Local draft of everything typed (not the attached files), offered back if the page is reopened
  const draft = useFormDraft({
    formId: 'dao-new',
    value: { title, description, lots, projectMasterId, launchDate, priority, nature, passationMode },
  });

  // Opened from a project's page ("Créer un DAO pour ce projet", ?projet=…): that project is chosen and its values
  // taken over, once the project list has loaded. Read from location (no useSearchParams: the page has no Suspense).
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || projectMasterId) return;
    const id = new URLSearchParams(window.location.search).get('projet');
    if (!id || !projectMasters.some(pm => pm.id === id)) return;
    prefilled.current = true;
    handleProjectMasterChange(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectMasters, projectMasterId]);
  type DaoNewDraft = NonNullable<typeof draft.pending>['value'];
  const restoreDraft = (d: DaoNewDraft) => {
    setTitle(d.title ?? '');
    setDescription(d.description ?? '');
    if (Array.isArray(d.lots) && d.lots.length) setLots(d.lots);
    setProjectMasterId(d.projectMasterId);
    setLaunchDate(reviveDate(d.launchDate));
    if (d.priority) setPriority(d.priority);
    if (d.nature) setNature(d.nature);
    if (d.passationMode) setPassationMode(d.passationMode);
  };

  // Field order matches the screen so the summary reads top to bottom.
  const formErrors: Record<string, string> = {
    ...(!title.trim() && { 'project-title': "Le titre de l’appel d’offres est obligatoire." }),
    ...(!projectMasterId && { 'project-master': 'Sélectionnez le projet associé.' }),
    ...getLotErrors(lots),
    ...(!launchDate && { 'launch-date': 'La date prévue pour le lancement est obligatoire.' }),
  };
  const visibleErrors = showErrors ? formErrors : {};
  const errorEntries = Object.entries(visibleErrors);

  const fieldA11y = (id: string) => ({
    'aria-invalid': !!visibleErrors[id],
    'aria-describedby': visibleErrors[id] ? fieldErrorId(id) : undefined,
  });

  /** Shows the error summary and moves focus to it when the form is incomplete (WCAG 3.3.1). */
  const validateBeforeAction = (): boolean => {
    if (isFormSubmittable && Object.keys(formErrors).length === 0) return true;
    setShowErrors(true);
    // Wait for the summary to render before focusing it
    requestAnimationFrame(() => errorSummaryRef.current?.focus());
    return false;
  };

  const focusField = (id: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const field = document.getElementById(id);
    field?.focus();
    field?.scrollIntoView({ block: 'center' });
  };

  if (!currentUser) return null;

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <main className={NEW_DAO_PAGE_FRAME}>
        <DocumentOwnershipProvider>
          <PageHeader
            back={{ onClick: () => router.back() }}
            title="Créer un dossier d’appel d’offres (DAO)"
            description="Remplissez les informations ci-dessous pour lancer un nouveau DAO."
          />
          <form onSubmit={e => e.preventDefault()} noValidate>
            <DraftRestoreBanner draft={draft} onRestore={restoreDraft} hasFiles />
            {errorEntries.length > 0 && (
              <div
                ref={errorSummaryRef}
                tabIndex={-1}
                role="alert"
                aria-labelledby="form-error-summary-title"
                className="mb-6 rounded-md border-2 border-destructive bg-destructive-subtle p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <h2 id="form-error-summary-title" className="flex items-center gap-2 font-semibold text-destructive">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                  {errorEntries.length === 1
                    ? '1 champ à corriger avant de continuer'
                    : `${errorEntries.length} champs à corriger avant de continuer`}
                </h2>
                <ul className="mt-2 list-disc space-y-1 pl-9 text-sm">
                  {errorEntries.map(([id, message]) => (
                    <li key={id}>
                      <a
                        href={`#${id}`}
                        onClick={focusField(id)}
                        className="text-destructive underline underline-offset-2"
                      >
                        {message}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Détails du DAO</CardTitle>
                <CardDescription>
                  Fournissez toutes les informations nécessaires pour le dossier d’appel d’offres.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="project-title">Titre de l’appel d’offres *</Label>
                    <Input
                      id="project-title"
                      placeholder="ex. : Rénovation du Système IT"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      required
                      {...fieldA11y('project-title')}
                      className={cn('truncate', invalidFieldClass)}
                    />
                    <FieldError fieldId="project-title" message={visibleErrors['project-title']} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="project-master">Projet associé *</Label>
                    <SearchableSelect
                      id="project-master"
                      value={projectMasterId}
                      onChange={handleProjectMasterChange}
                      options={projectMasterOptions}
                      placeholder="Sélectionner un projet…"
                      searchPlaceholder="Rechercher un projet…"
                      className={invalidFieldClass}
                      {...fieldA11y('project-master')}
                    />
                    <FieldError fieldId="project-master" message={visibleErrors['project-master']} />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="dao-direction">Direction</Label>
                    <Input id="dao-direction" value={directionAbbr} readOnly />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dao-division">Division</Label>
                    <Input id="dao-division" value={divisionAbbr} readOnly />
                  </div>
                </div>

                {/* Lots Section */}
                <LotSection lots={lots} onLotsChange={setLots} disabled={isFormDisabled} errors={visibleErrors} />

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="dao-priority">Priorité</Label>
                    <Select value={priority} onValueChange={v => setPriority(v as Priority)}>
                      <SelectTrigger id="dao-priority">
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
                    <Label htmlFor="launch-date">Date prévue pour le lancement *</Label>
                    <Popover open={isLaunchDatePickerOpen} onOpenChange={setIsLaunchDatePickerOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          id="launch-date"
                          variant={'outline'}
                          {...fieldA11y('launch-date')}
                          className={cn(
                            'w-full justify-start text-left font-normal',
                            !launchDate && 'text-muted-foreground',
                            invalidFieldClass
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {launchDate ? formatDateTime(launchDate, 'd MMMM yyyy') : <span>Choisir une date</span>}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0">
                        <Calendar
                          mode="single"
                          selected={launchDate}
                          onSelect={d => {
                            if (d) setLaunchDate(d);
                            setIsLaunchDatePickerOpen(false);
                          }}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FieldError fieldId="launch-date" message={visibleErrors['launch-date']} />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="dao-nature">Nature des travaux</Label>
                    <Select value={nature} onValueChange={v => setNature(v as Nature)}>
                      <SelectTrigger id="dao-nature">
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
                    <Label htmlFor="dao-passation">Mode de passation</Label>
                    <Select value={passationMode} onValueChange={v => setPassationMode(v as PassationMode)}>
                      <SelectTrigger id="dao-passation">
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
                  <Textarea
                    id="description"
                    placeholder="Une brève description du projet et de ses objectifs."
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />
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

                  {/* Document Checklist - displays required docs for creation stage */}
                  <DocumentChecklist
                    documents={documents}
                    currentStage={PROJECT_STAGES.ELABORATION}
                    projectId=""
                    className="mt-4 border-none bg-muted"
                    currentUserId={currentUser?.id}
                  />
                </div>
              </CardContent>
              <CardFooter className="flex-wrap justify-end gap-4">
                <div className="mr-auto">
                  <DraftSavedStatus savedAt={draft.savedAt} />
                </div>
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => {
                    if (validateBeforeAction()) handleSaveDraft();
                  }}
                  loading={isFormDisabled}
                >
                  {!isFormDisabled && <Save className="mr-2" />}
                  {isUploading ? 'Téléversement…' : 'Enregistrer en brouillon'}
                </Button>
                <Button
                  type="button"
                  loading={isFormDisabled}
                  onClick={() => {
                    if (!validateBeforeAction()) return;
                    setActionDate(new Date());
                    setIsSubmitDialogOpen(true);
                  }}
                >
                  {!isFormDisabled && <Send className="mr-2" />}
                  {isUploading ? 'Téléversement…' : 'Soumettre pour validation'}
                </Button>
                <Dialog open={isSubmitDialogOpen} onOpenChange={setIsSubmitDialogOpen}>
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
                          <Button
                            variant={'outline'}
                            className={cn(
                              'w-full justify-start text-left font-normal',
                              !actionDate && 'text-muted-foreground'
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {actionDate ? (
                              format(actionDate, 'd MMMM yyyy', { locale: fr })
                            ) : (
                              <span>Choisir une date</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={actionDate}
                            onSelect={d => {
                              if (d) setActionDate(d);
                              setIsActionDatePickerOpen(false);
                            }}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <DialogFooter>
                      <DialogClose asChild>
                        <Button variant="outline" disabled={isFormDisabled}>
                          Annuler
                        </Button>
                      </DialogClose>
                      <Button onClick={() => handleCreateAndSubmit(actionDate)} loading={isFormDisabled}>
                        {isUploading ? 'Téléversement…' : 'Confirmer et soumettre'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </CardFooter>
            </Card>
          </form>
        </DocumentOwnershipProvider>
      </main>
    </div>
  );
}

export default withAuth(NewDaoPage, ['ST', 'Admin']);
