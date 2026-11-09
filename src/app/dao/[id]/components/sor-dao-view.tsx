'use client';

import type { Project, User } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, X, MessageSquare, AlertCircle } from 'lucide-react';
import { useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { toApiDate } from '@/lib/formatDateTime';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';
import { formatMAD } from '@/lib/format-amount';

interface SorDaoViewProps {
  project: Project;
  user: User;
}

export default function SorDaoView({ project, user }: SorDaoViewProps) {
  const updateProject = useProjectStore(state => state.updateProject);

  const { addNotification } = useNotificationStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
  // Get awarded bids from lots (new architecture)
  const awardedBids = useMemo(() => {
    return project.dao.lots
      .filter(lot => lot.awardedBidId)
      .map(lot => lot.bids?.find(b => b.id === lot.awardedBidId))
      .filter(Boolean);
  }, [project.dao.lots]);
  const awardedBid = awardedBids[0]; // For backwards compatibility
  const [comments, setComments] = useState('');
  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory ? ['actions', 'dao', 'timeline', 'history'] : ['actions', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();

  const isPaymentReviewStage = project.payment?.status === 'En examen SOR';

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  const handleValidate = async (submissionDate: Date) => {
    setIsLoading(true);
    try {
      const updatedProject: Project = {
        ...project,
        payment: { ...project.payment!, status: 'En examen TP', paymentOrderUrl: '#' },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.PAYMENT_FILE_VALIDATED_SOR,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'TP',
        actorId: user.id,
        projectId: project.id!,
        message: `Le dossier de paiement pour "${project.name}" attend votre approbation finale.`,
      });

      showSuccess('Validé!', 'Le dossier de paiement a été validé et transmis au Trésorier Payeur.');
    } catch (error) {
      handleApiError(error, 'validation du dossier de paiement');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReject = async (submissionDate: Date) => {
    if (!comments) {
      const errorDetails = handleApiError(
        new Error('Les commentaires sont obligatoires pour un rejet.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      return;
    }
    setIsLoading(true);
    try {
      const updatedProject: Project = {
        ...project,
        payment: { ...project.payment!, status: 'Rejeté par SOR', sorRemarks: comments },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.PAYMENT_FILE_REJECTED_SOR,
            details: comments,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SM',
        actorId: user.id,
        projectId: project.id!,
        message: `Le dossier de paiement pour "${project.name}" a été rejeté.`,
      });

      showSuccess('Rejeté', 'Le dossier de paiement a été retourné au Service Marché pour corrections.');
    } catch (error) {
      handleApiError(error, 'rejet du dossier de paiement');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} />

      <DaoTabPanel value="actions">
        {!isPaymentReviewStage ? (
          <Card>
            <CardHeader>
              <CardTitle>Accès non requis</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Votre intervention n’est pas requise à ce stade du projet.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Dossier de paiement</CardTitle>
                <CardDescription>Éléments clés pour la validation.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="space-y-1">
                    <p className="font-medium text-muted-foreground">Attributaire</p>
                    <p className="font-semibold">{awardedBid?.companyName || 'N/A'}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-medium text-muted-foreground">Montant à payer</p>
                    <p className="font-semibold text-lg">{formatMAD(awardedBid?.amount)}</p>
                  </div>
                  <div className="pt-4">
                    <Button variant="outline" className="w-full" asChild>
                      <a href={project.payment?.paymentFileUrl} target="_blank" rel="noopener noreferrer">
                        <FileText className="mr-2 h-4 w-4" />
                        Voir le dossier de paiement
                      </a>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card className="border-info-border bg-info-subtle">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4">
                    <div className="p-2 bg-info-subtle rounded-full">
                      <FileText className="h-5 w-5 text-info" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold text-info-text">Gestion des documents</h4>
                      <p className="text-sm text-info-text mt-1">
                        Vous pouvez consulter ou ajouter des documents liés au paiement.
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      className="border-info-border text-info-text hover:bg-info-subtle hover:text-info-text"
                      onClick={() => setActiveTab('dao')}
                    >
                      Gérer les documents
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="overflow-hidden shadow-lg bg-card backdrop-blur-sm">
                <CardHeader className="pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary-subtle rounded-lg">
                      <MessageSquare className="h-5 w-5 text-primary" />
                    </div>
                    <div className="space-y-1">
                      <CardTitle className="text-xl font-semibold">Votre décision</CardTitle>
                      <CardDescription>Validez le dossier ou demandez des corrections.</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="comments" className="text-sm font-semibold flex items-center justify-between">
                      <span>Commentaires / remarques (en cas de rejet)</span>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold bg-muted px-2 py-1 rounded">
                        Obligatoire pour le rejet
                      </span>
                    </Label>
                    <Textarea
                      id="comments"
                      placeholder="Laissez vos commentaires ici… Vos remarques seront transmises au Service Marché."
                      className="min-h-32 resize-none transition-all focus:ring-4 focus:ring-primary-border border-border"
                      value={comments}
                      onChange={e => setComments(e.target.value)}
                      disabled={isLoading}
                    />
                    {!comments && (
                      <div className="flex items-center gap-2 text-xs text-warning-text font-medium">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>Saisissez un commentaire pour rejeter le dossier</span>
                      </div>
                    )}
                  </div>
                </CardContent>
                <CardFooter className="flex flex-row gap-4 pt-6 bg-muted-subtle border-t">
                  <ActionDialogWithDate
                    triggerButton={
                      <Button className="flex-1 h-11 font-semibold shadow-sm" variant="success" loading={isLoading}>
                        <Check className="mr-2 h-5 w-5" />
                        Valider et transmettre
                      </Button>
                    }
                    title="Confirmer la validation ?"
                    description="Le dossier de paiement sera transmis au Trésorier Payeur pour approbation finale. Cette action est irréversible."
                    onConfirm={handleValidate}
                    lastActionDate={lastActionDate}
                    isLoading={isLoading}
                    confirmButtonText="Valider et transmettre"
                  />

                  <ActionDialogWithDate
                    triggerButton={
                      <Button
                        variant="destructive"
                        className="flex-1 h-11 font-semibold shadow-sm"
                        disabled={!comments}
                        loading={isLoading}
                      >
                        <X className="mr-2 h-5 w-5" />
                        Rejeter le Dossier
                      </Button>
                    }
                    title="Confirmer le rejet ?"
                    description="Le dossier de paiement sera retourné au Service Marché avec vos commentaires pour correction."
                    onConfirm={handleReject}
                    lastActionDate={lastActionDate}
                    isLoading={isLoading}
                    confirmButtonVariant="destructive"
                    confirmButtonText="Confirmer le rejet"
                  />
                </CardFooter>
              </Card>
            </div>
          </div>
        )}
      </DaoTabPanel>

      <DaoTabPanel value="dao">
        <DaoDetails project={project} user={user} canEditDocuments={isPaymentReviewStage} />
      </DaoTabPanel>

      <DaoTabPanel value="timeline">
        <ProvisionalTimeline project={project} />
      </DaoTabPanel>

      {canViewHistory && (
        <DaoTabPanel value="history">
          <HistoryLog history={project.history} markets={project.markets} />
        </DaoTabPanel>
      )}
    </Tabs>
  );
}
