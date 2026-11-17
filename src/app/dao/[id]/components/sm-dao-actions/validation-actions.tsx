import { useMemo, useState } from 'react';
import { Send, X } from 'lucide-react';
import { CE_FULL_NAME } from '@/lib/organization';
import { useReferenceCheck, referenceCheckMessage } from '@/hooks/use-reference-check';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { Project } from '@/models/project';

interface ValidationActionsProps {
  project: Project;
  /** Resolve to false when the DAO was not sent: the dialog then stays open with what was typed. */
  handleSendToCE: (actionDate: Date, reference?: string, response?: string) => unknown;
  handleReturnToST: (actionDate: Date, comments: string) => unknown;
  /** Why the decision can't be taken yet (documents to read…): the buttons wait and point to it (#sm-validation-blocked). */
  blockedReason?: string | null;
  /** The CE returned the DAO: transmitting again offers a reply to its remarks */
  answersCeRemarks?: boolean;
  /** Per-version reviews: why « Transmettre » waits (a piece undecided or « non conforme »), shown by the panel */
  forwardBlockedReason?: string | null;
  /** Per-version reviews: why « Retourner » waits (no piece declared « non conforme » or missing) */
  returnBlockedReason?: string | null;
  /** The reads and reviews are still loading: both buttons wait, with no reason yet (nothing is known) */
  checking?: boolean;
}

/** The id of the blocked reason the panel shows above these buttons */
export const VALIDATION_BLOCKED_ID = 'sm-validation-blocked';

export function ValidationActions({
  project,
  handleSendToCE,
  handleReturnToST,
  blockedReason,
  answersCeRemarks = false,
  forwardBlockedReason,
  returnBlockedReason,
  checking = false,
}: ValidationActionsProps) {
  const [daoReference, setDaoReference] = useState('');
  const [referenceError, setReferenceError] = useState<string>();
  const daoReferenceCheck = useReferenceCheck('dao', daoReference, project.id);
  const daoReferenceMessage = referenceCheckMessage(daoReferenceCheck, 'dao');
  const needsReference = !project.dao.reference;

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  const blockedId = VALIDATION_BLOCKED_ID;

  const confirmSend = async (date: Date, response: string) => {
    if (needsReference) {
      const reference = daoReference.trim();
      if (!reference) {
        setReferenceError('La référence du DAO est obligatoire.');
        return false;
      }
      if (daoReferenceCheck.status === 'taken') {
        setReferenceError(daoReferenceMessage ?? 'Cette référence est déjà utilisée.');
        return false;
      }
      if (daoReferenceCheck.status === 'checking') {
        setReferenceError('Vérification de la référence en cours, réessayez dans un instant.');
        return false;
      }
    }
    setReferenceError(undefined);
    const sent = await handleSendToCE(date, needsReference ? daoReference.trim() : undefined, response);
    if (sent !== false) setDaoReference('');
    return sent;
  };

  // Buttons only: the Action panel shows the blocked reason (with this id) above them, and places them
  return (
    <>
      {returnBlockedReason && !blockedReason && !checking && (
        <span id={`${blockedId}-return`} className="sr-only">
          {returnBlockedReason}
        </span>
      )}
      <ActionDialogWithDate
        triggerButton={
          <Button
            variant="outline"
            disabled={checking || !!blockedReason || !!returnBlockedReason}
            title={!blockedReason && !checking ? (returnBlockedReason ?? undefined) : undefined}
            aria-describedby={
              checking ? undefined : blockedReason ? blockedId : returnBlockedReason ? `${blockedId}-return` : undefined
            }
          >
            <X aria-hidden="true" />
            Retourner au ST pour corrections
          </Button>
        }
        title="Retourner le DAO au ST ?"
        description="Le DAO repart en élaboration ; le Service Technique reçoit vos remarques."
        comment={{
          label: 'Corrections demandées',
          hint: 'Détaillez ce qui doit être corrigé.',
          placeholder: 'Les spécifications techniques manquent de clarté…',
          required: true,
        }}
        draftId={`sm-return:${project.id}`}
        onConfirm={(date, comment) => handleReturnToST(date, comment)}
        lastActionDate={lastActionDate}
        confirmButtonVariant="destructive"
        confirmButtonText="Retourner au ST"
      />
      <ActionDialogWithDate
        triggerButton={
          <Button
            disabled={checking || !!blockedReason || !!forwardBlockedReason}
            aria-describedby={!checking && (blockedReason || forwardBlockedReason) ? blockedId : undefined}
          >
            <Send aria-hidden="true" />
            Transmettre au CE pour validation
          </Button>
        }
        title="Transmettre au CE ?"
        description={`Le DAO sera envoyé au ${CE_FULL_NAME} pour validation. Assurez-vous que les corrections du ST ont été intégrées.`}
        comment={
          answersCeRemarks
            ? {
                label: 'Réponse aux remarques du CE (facultatif)',
                hint: 'Indiquez ce qui a été corrigé : le Contrôleur d’État le lira avant de réexaminer le DAO.',
                placeholder: 'Remarque sur l’article 12 intégrée, délai d’exécution du lot 1 corrigé…',
              }
            : undefined
        }
        draftId={answersCeRemarks ? `sm-response:${project.id}` : undefined}
        onConfirm={(date, comment) => confirmSend(date, comment)}
        onOpenChange={open => open && setReferenceError(undefined)}
        lastActionDate={lastActionDate}
        confirmButtonText="Transmettre au CE"
      >
        {needsReference && (
          <FormField
            id="dao-reference"
            label="Référence du DAO"
            hint={daoReferenceMessage ?? 'Obligatoire et unique (numéro/année, ex. 05/2025).'}
            required
            error={referenceError}
          >
            <Input
              value={daoReference}
              onChange={e => {
                setDaoReference(e.target.value);
                setReferenceError(undefined);
              }}
              placeholder="Ex. : 05/2025"
              aria-invalid={daoReferenceCheck.status === 'taken' || !!referenceError}
            />
          </FormField>
        )}
      </ActionDialogWithDate>
    </>
  );
}
