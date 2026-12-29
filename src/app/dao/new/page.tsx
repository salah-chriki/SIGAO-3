'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { useRouter } from 'next/navigation';
import { useProjectStore } from '@/stores/project-store';
import type { Project, Document, Priority, Nature, PassationMode } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { ToastAction } from '@/components/ui/toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FilePlus2, Save, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { useProjectMasterOptions } from '@/stores/project-master-store';
import { DOCUMENTS_ADD_ID, DocumentUploader, missingAtCreation } from '@/components/shared/document-uploader';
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
} from '@/components/ui/dialog';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { useAuthStore } from '@/stores/auth-store';
import { withAuth } from '@/hooks/withAuth';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { parseApiDate, toApiDate } from '@/lib/formatDateTime';
import { DaoFormFields } from './components';
import { useFormDraft } from '@/hooks/use-form-draft';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { reviveDate } from '@/lib/form-drafts';
import { NEW_DAO_PAGE_FRAME } from '@/lib/page-frames';
import { getDaoFormErrors, toModelLots, type FormLot } from '@/lib/dao-form';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { FormField } from '@/components/ui/form-field';
import { DateField, dateFieldError } from '@/components/ui/date-field';
import { categorizeError } from '@/lib/error-handling';
import { logger } from '@/lib/logger';

/** The fields a chosen project filled in, to tell the user. */
interface TakenOver {
  changed: string[];
  projectTitle: string;
}

const takenOverToast = ({ changed, projectTitle }: TakenOver) => ({
  title: 'Champs repris du projet',
  description: `${changed.join(', ')} : valeurs de « ${projectTitle} ». Vous pouvez les modifier.`,
});

function NewDaoPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { showSuccess } = useErrorHandler();
  const { user: currentUser } = useAuthStore();
  const addProject = useProjectStore(state => state.addProject);
  const addProjectWithDocuments = useProjectStore(state => state.addProjectWithDocuments);
  const { projectMasters } = useProjectMasterOptions();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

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

  // Upload progress state, and which button started it (only that one says « Téléversement… »)
  const [isUploading, setIsUploading] = useState(false);
  const [busyAction, setBusyAction] = useState<'draft' | 'submit' | null>(null);
  /** The user tried to submit: the missing required pieces are then listed in the error summary. */
  const [submitTried, setSubmitTried] = useState(false);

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
  const applyProjectMaster = (pmId: string): TakenOver | null => {
    setProjectMasterId(pmId === 'none' ? undefined : pmId);
    if (pmId === 'none') return null;
    const pm = projectMasters.find(p => p.id === pmId);
    if (!pm) return null;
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
    return changed.length > 0 ? { changed, projectTitle: pm.title } : null;
  };
  const handleProjectMasterChange = (pmId: string) => {
    const takenOver = applyProjectMaster(pmId);
    if (takenOver) toast(takenOverToast(takenOver));
  };

  const formValues = { title, description, lots, projectMasterId, launchDate, priority, nature, passationMode };
  // Field order matches the screen so the summary reads top to bottom.
  const formErrors = getDaoFormErrors(formValues);
  const missingPieces = missingAtCreation(documents);
  // the required pieces matter only to submit (a draft can be saved without them), so they join the summary after a
  // submit attempt, last, like the documents on the screen
  const documentErrors: Record<string, string> =
    submitTried && missingPieces.length > 0
      ? {
          [DOCUMENTS_ADD_ID]: `Pour soumettre, joignez : ${missingPieces.map(p => p.label).join(', ')}.`,
        }
      : {};
  const visibleErrors = { ...(showErrors ? formErrors : {}), ...documentErrors };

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
    setBusyAction('draft');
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
        savedProject = await addProjectWithDocuments(newProject, files, categories);
      } else {
        savedProject = await addProject(newProject);
      }
      if (!savedProject) throw new Error('La sauvegarde du brouillon a échoué.');

      documentUploaderRef.current?.clearErrors();
      showSuccess(
        'Brouillon enregistré',
        `Le DAO « ${title.trim()} » a été enregistré. Vous pouvez continuer à le modifier.`
      );
      draft.clear();
      router.push(`/dao/${savedProject.id}`);
    } catch (error) {
      // Everything typed (and the attached files) stays on the page
      logger.error('Error saving draft:', error);
      reportFailure('Échec de l’enregistrement', error, files.length > 0 ? () => handleSaveDraft() : undefined);
    } finally {
      setIsLoading(false);
      setIsUploading(false);
      setBusyAction(null);
    }
  };

  const handleCreateAndSubmit = async (submissionDate: Date) => {
    const projectData = createProjectBaseData();
    if (!currentUser || !projectData) return;

    const files = documentUploaderRef.current?.getFileObjects() || [];
    const categories = documentUploaderRef.current?.getDocumentCategories() || [];

    // checked before the dialog opens (validateBeforeAction); kept here in case the files changed since
    if (missingAtCreation(categories.map(category => ({ category }))).length > 0) {
      setIsSubmitDialogOpen(false);
      setSubmitTried(true);
      focusErrorSummary(errorSummaryRef);
      return;
    }

    setIsLoading(true);
    setBusyAction('submit');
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
            stage: PROJECT_STAGES.EXAMEN_SM,
            actionDate: toApiDate(submissionDate),
          },
        ],
      } as Project;
      newProject.dao.stage = PROJECT_STAGES.EXAMEN_SM;

      let savedProject: Project | undefined;
      if (files.length > 0) {
        setIsUploading(true);
        savedProject = await addProjectWithDocuments(newProject, files, categories);
      } else {
        savedProject = await addProject(newProject);
      }
      if (!savedProject) throw new Error('La création et la soumission du DAO ont échoué.');

      documentUploaderRef.current?.clearErrors();
      setIsSubmitDialogOpen(false);

      showSuccess('DAO soumis', `Le DAO « ${title.trim()} » a été créé et soumis pour validation.`);
      draft.clear();
      router.push(`/dao/${savedProject.id}`);
    } catch (error) {
      logger.error('Error creating and submitting DAO:', error);
      reportFailure(
        'Échec de la soumission',
        error,
        files.length > 0 ? () => handleCreateAndSubmit(submissionDate) : undefined
      );
    } finally {
      setIsLoading(false);
      setIsUploading(false);
      setBusyAction(null);
    }
  };

  const isFormDisabled = isLoading || isUploading;

  // Local draft of everything typed (not the attached files), offered back if the page is reopened
  const draft = useFormDraft({ formId: 'dao-new', value: formValues });

  // Opened from a project's page ("Créer un DAO pour ce projet", ?projet=…): that project is chosen and its values
  // taken over, once the project list has loaded. Read from location (no useSearchParams: the page has no Suspense).
  const hydrated = useHasHydrated();
  const [prefilled, setPrefilled] = useState(false);
  const [prefillNotice, setPrefillNotice] = useState<TakenOver | null>(null);
  if (hydrated && !prefilled && !projectMasterId) {
    const id = new URLSearchParams(window.location.search).get('projet');
    if (id && projectMasters.some(pm => pm.id === id)) {
      setPrefilled(true);
      setPrefillNotice(applyProjectMaster(id));
    }
  }
  useEffect(() => {
    if (prefillNotice) toast(takenOverToast(prefillNotice));
  }, [prefillNotice, toast]);
  type DaoNewDraft = NonNullable<typeof draft.pending>['value'];
  const restoreDraft = (d: DaoNewDraft) => {
    setTitle(d.title ?? '');
    setDescription(d.description ?? '');
    if (Array.isArray(d.lots) && d.lots.length) setLots(d.lots);
    // a project deleted since the draft was saved is not put back
    setProjectMasterId(
      d.projectMasterId && projectMasters.some(pm => pm.id === d.projectMasterId) ? d.projectMasterId : undefined
    );
    setLaunchDate(reviveDate(d.launchDate));
    if (d.priority) setPriority(d.priority);
    if (d.nature) setNature(d.nature);
    if (d.passationMode) setPassationMode(d.passationMode);
  };

  /** Shows the error summary and moves focus to it when the form is incomplete (WCAG 3.3.1). */
  const validateBeforeAction = ({ submit = false } = {}): boolean => {
    setSubmitTried(submit);
    const piecesMissing = submit && missingPieces.length > 0;
    if (Object.keys(formErrors).length === 0 && !piecesMissing) return true;
    if (Object.keys(formErrors).length > 0) setShowErrors(true);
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
            breadcrumbs={[
              { label: 'Appels d’offres', href: '/daos' },
              { label: 'Nouveau DAO', icon: FilePlus2 },
            ]}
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
                    disabled={isFormDisabled}
                    showMissing={submitTried}
                  />
                </section>
              </CardContent>
              <CardFooter className="flex-wrap justify-end gap-4">
                <div className="mr-auto">
                  <DraftSavedStatus savedAt={draft.savedAt} />
                </div>
                <Button variant="secondary" type="submit" loading={isFormDisabled}>
                  {!isFormDisabled && <Save aria-hidden="true" />}
                  {isUploading && busyAction === 'draft' ? 'Téléversement…' : 'Enregistrer en brouillon'}
                </Button>
                <Button
                  type="button"
                  loading={isFormDisabled}
                  onClick={() => {
                    if (!validateBeforeAction({ submit: true })) return;
                    setActionDate(new Date());
                    setActionDateError(undefined);
                    setIsSubmitDialogOpen(true);
                  }}
                >
                  {!isFormDisabled && <Send aria-hidden="true" />}
                  {isUploading && busyAction === 'submit' ? 'Téléversement…' : 'Soumettre pour validation'}
                </Button>
              </CardFooter>
            </Card>
          </form>
          {/* Outside the page form: its Enter submits the confirmation, not the draft */}
          <Dialog open={isSubmitDialogOpen} onOpenChange={open => !isFormDisabled && setIsSubmitDialogOpen(open)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Créer le DAO et le soumettre ?</DialogTitle>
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
                  hint="Aujourd’hui au plus tard."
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
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isFormDisabled}
                    onClick={() => setIsSubmitDialogOpen(false)}
                  >
                    Annuler
                  </Button>
                  <Button type="submit" loading={isFormDisabled}>
                    {isUploading ? 'Téléversement…' : 'Créer et soumettre'}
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
