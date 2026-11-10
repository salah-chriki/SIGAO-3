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
import { Save, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { DocumentUploader } from '@/components/shared/document-uploader';
import type { DocumentUploaderRef } from '@/lib/types';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import { withAuth } from '@/hooks/withAuth';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { parseApiDate, toApiDate } from '@/lib/formatDateTime';
import { DaoFormFields } from './components';
import { checkPhaseGating, getPhaseGatingWarningMessage } from '@/lib/phase-gating';
import { DocumentChecklist } from '@/components/shared/document-checklist';
import { useProjectsDataset } from '@/hooks/use-projects-dataset';
import { useFormDraft } from '@/hooks/use-form-draft';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { reviveDate } from '@/lib/form-drafts';
import { NEW_DAO_PAGE_FRAME } from '@/lib/page-frames';
import { getDaoFormErrors, toModelLots, type FormLot } from '@/lib/dao-form';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { FormField } from '@/components/ui/form-field';
import { DateField, dateFieldError } from '@/components/ui/date-field';
import { categorizeError } from '@/lib/error-handling';

function NewDaoPage() {
  useProjectsDataset();
  const router = useRouter();
  const { toast } = useToast();
  const { showSuccess } = useErrorHandler();
  const { user: currentUser } = useAuthStore();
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
  const [lots, setLots] = useState<FormLot[]>([{ lotNumber: '1', title: '', description: '', estimatedBudget: '' }]);
  const [projectMasterId, setProjectMasterId] = useState<string | undefined>();
  const [launchDate, setLaunchDate] = useState<Date>();
  const [priority, setPriority] = useState<Priority>('Moyenne');
  const [nature, setNature] = useState<Nature>('Services');
  const [passationMode, setPassationMode] = useState<PassationMode>('AO');
  const [actionDate, setActionDate] = useState<Date | undefined>(new Date());
  const [actionDateError, setActionDateError] = useState<string>();
  const [documents, setDocuments] = useState<Document[]>([]);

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

  const formValues = { title, description, lots, projectMasterId, launchDate, priority, nature, passationMode };
  // Field order matches the screen so the summary reads top to bottom.
  const formErrors = getDaoFormErrors(formValues);
  const visibleErrors = showErrors ? formErrors : {};

  /** The project as the API expects it: trimmed text, amounts as numbers, the calendar day of the launch date. */
  const createProjectBaseData = (): Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'history'> | null => {
    if (!currentUser || !projectMasterId || Object.keys(formErrors).length > 0) return null;
    return {
      projectMasterId,
      initiatorId: currentUser.id,
      divisionId,
      directionId,
      dao: {
        title: title.trim(),
        description: description.trim(),
        stage: PROJECT_STAGES.ELABORATION, // Default stage
        priority,
        nature,
        passationMode,
        lots: toModelLots(lots),
        expectedLaunchDate: toApiDate(launchDate),
        documents,
      },
    } as Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'history'>;
  };

  /** One toast with the reason (the API's, in French) and a retry when files were attached. */
  const reportFailure = (title: string, error: unknown, retry?: () => void) => {
    toast({
      variant: 'destructive',
      title,
      description: categorizeError(error).userMessage,
      action: retry ? (
        <ToastAction altText="Réessayer" onClick={retry}>
          Réessayer
        </ToastAction>
      ) : undefined,
    });
  };

  const handleSaveDraft = async () => {
    const projectData = createProjectBaseData();
    if (!projectData || !currentUser) return;

    setIsLoading(true);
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
      } as Project;

      let savedProject: Project | undefined;
      if (files.length > 0) {
        setIsUploading(true);
        savedProject = await addProjectWithDocuments(newProject, files, categories as any);
      } else {
        savedProject = await addProject(newProject);
      }
      if (!savedProject) throw new Error('La sauvegarde du brouillon a échoué.');

      documentUploaderRef.current?.clearErrors();
      showSuccess('Brouillon enregistré', `Le DAO « ${title.trim()} » a été enregistré. Vous pouvez continuer à le modifier.`);
      draft.clear();
      router.push(`/dao/${savedProject.id}`);
    } catch (error) {
      // Everything typed (and the attached files) stays on the page
      console.error('Error saving draft:', error);
      reportFailure('Échec de l’enregistrement', error, files.length > 0 ? () => handleSaveDraft() : undefined);
    } finally {
      setIsLoading(false);
      setIsUploading(false);
    }
  };

  const handleCreateAndSubmit = async (submissionDate: Date) => {
    const projectData = createProjectBaseData();
    if (!currentUser || !projectData) return;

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
    const gatingCheck = checkPhaseGating(fakeDocuments, PROJECT_STAGES.ELABORATION, consultedIds, new Map(), currentUser.id);
    if (!gatingCheck.canAdvance) {
      toast({
        title: 'Documents manquants',
        description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.ELABORATION),
        duration: 10000,
      });
      return;
    }

    setIsLoading(true);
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
      } as Project;
      newProject.dao.stage = PROJECT_STAGES.VALIDATION_SM;

      let savedProject: Project | undefined;
      if (files.length > 0) {
        setIsUploading(true);
        savedProject = await addProjectWithDocuments(newProject, files, categories as any);
      } else {
        savedProject = await addProject(newProject);
      }
      if (!savedProject) throw new Error('La création et la soumission du DAO ont échoué.');

      documentUploaderRef.current?.clearErrors();
      setIsSubmitDialogOpen(false);
      await addNotification({
        userRole: 'SM',
        actorId: currentUser.id,
        projectId: savedProject.id!,
        message: `Le DAO "${savedProject.name}" vous a été soumis pour validation.`,
      });

      showSuccess('DAO soumis', `Le DAO « ${title.trim()} » a été créé et soumis pour validation.`);
      draft.clear();
      router.push(`/dao/${savedProject.id}`);
    } catch (error) {
      console.error('Error creating and submitting DAO:', error);
      reportFailure(
        'Échec de la soumission',
        error,
        files.length > 0 ? () => handleCreateAndSubmit(submissionDate) : undefined
      );
    } finally {
      setIsLoading(false);
      setIsUploading(false);
    }
  };

  const isFormDisabled = isLoading || isUploading;

  // Local draft of everything typed (not the attached files), offered back if the page is reopened
  const draft = useFormDraft({ formId: 'dao-new', value: formValues });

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
    // a project deleted since the draft was saved is not put back
    setProjectMasterId(d.projectMasterId && projectMasters.some(pm => pm.id === d.projectMasterId) ? d.projectMasterId : undefined);
    setLaunchDate(reviveDate(d.launchDate));
    if (d.priority) setPriority(d.priority);
    if (d.nature) setNature(d.nature);
    if (d.passationMode) setPassationMode(d.passationMode);
  };

  /** Shows the error summary and moves focus to it when the form is incomplete (WCAG 3.3.1). */
  const validateBeforeAction = (): boolean => {
    if (Object.keys(formErrors).length === 0) return true;
    setShowErrors(true);
    focusErrorSummary(errorSummaryRef);
    return false;
  };

  const today = new Date();
  const confirmSubmit = () => {
    // the creation is dated today at the latest: the server refuses a future action date
    const error = dateFieldError(actionDate, { label: 'la date de soumission', max: today });
    setActionDateError(error);
    if (error || !actionDate) {
      document.getElementById('submission-date')?.focus();
      return;
    }
    void handleCreateAndSubmit(actionDate);
  };

  if (!currentUser) return null;

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <main className={NEW_DAO_PAGE_FRAME}>
        <DocumentOwnershipProvider>
          <PageHeader
            back={{ onClick: () => router.back() }}
            breadcrumbs={[{ label: 'Appels d’offres', href: '/daos' }, { label: 'Nouveau DAO' }]}
            title="Créer un dossier d’appel d’offres (DAO)"
            description="Remplissez les informations ci-dessous pour lancer un nouveau DAO. Les champs marqués d’un * sont obligatoires."
          />
          <form
            onSubmit={e => {
              // Enter in a field saves the draft, like the first button
              e.preventDefault();
              if (!isFormDisabled && validateBeforeAction()) void handleSaveDraft();
            }}
            noValidate
            aria-busy={isFormDisabled}
          >
            <DraftRestoreBanner draft={draft} onRestore={restoreDraft} hasFiles />
            <ErrorSummary ref={errorSummaryRef} errors={visibleErrors} className="mb-6" />
            <Card>
              <CardHeader>
                <CardTitle>Détails du DAO</CardTitle>
                <CardDescription>
                  Fournissez toutes les informations nécessaires pour le dossier d’appel d’offres.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <DaoFormFields
                  values={formValues}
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
                  errors={visibleErrors}
                  disabled={isFormDisabled}
                />
                <section aria-labelledby="dao-new-documents" className="space-y-2">
                  <h3 id="dao-new-documents" className="text-sm font-medium">
                    Documents attachés
                  </h3>
                  <DocumentUploader
                    ref={documentUploaderRef}
                    documents={documents}
                    setDocuments={setDocuments}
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
                </section>
              </CardContent>
              <CardFooter className="flex-wrap justify-end gap-4">
                <div className="mr-auto">
                  <DraftSavedStatus savedAt={draft.savedAt} />
                </div>
                <Button variant="secondary" type="submit" loading={isFormDisabled}>
                  {!isFormDisabled && <Save className="mr-2" aria-hidden="true" />}
                  {isUploading ? 'Téléversement…' : 'Enregistrer en brouillon'}
                </Button>
                <Button
                  type="button"
                  loading={isFormDisabled}
                  onClick={() => {
                    if (!validateBeforeAction()) return;
                    setActionDate(new Date());
                    setActionDateError(undefined);
                    setIsSubmitDialogOpen(true);
                  }}
                >
                  {!isFormDisabled && <Send className="mr-2" aria-hidden="true" />}
                  {isUploading ? 'Téléversement…' : 'Soumettre pour validation'}
                </Button>
              </CardFooter>
            </Card>
          </form>
          {/* Outside the page form: its Enter submits the confirmation, not the draft */}
          <Dialog open={isSubmitDialogOpen} onOpenChange={open => !isFormDisabled && setIsSubmitDialogOpen(open)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Confirmer la soumission ?</DialogTitle>
                <DialogDescription>
                  Le DAO sera créé et immédiatement transmis au Service Marché pour validation.
                </DialogDescription>
              </DialogHeader>
              <form
                noValidate
                className="space-y-4"
                onSubmit={e => {
                  e.preventDefault();
                  confirmSubmit();
                }}
              >
                <FormField
                  id="submission-date"
                  label="Date de soumission"
                  hint="Saisissez la date ou choisissez-la dans le calendrier. Elle ne peut pas être dans le futur."
                  required
                  error={actionDateError}
                >
                  <DateField
                    value={actionDate}
                    onChange={d => {
                      setActionDate(d);
                      setActionDateError(undefined);
                    }}
                    max={today}
                    disabled={isFormDisabled}
                  />
                </FormField>
                <DialogFooter className="gap-2 sm:gap-0">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isFormDisabled}
                    onClick={() => setIsSubmitDialogOpen(false)}
                  >
                    Annuler
                  </Button>
                  <Button type="submit" loading={isFormDisabled}>
                    {isUploading ? 'Téléversement…' : 'Confirmer et soumettre'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </DocumentOwnershipProvider>
      </main>
    </div>
  );
}

export default withAuth(NewDaoPage, ['ST', 'Admin']);
