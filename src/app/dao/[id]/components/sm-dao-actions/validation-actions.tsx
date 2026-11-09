import { useMemo, useState } from 'react';
import { AlertCircle, Send, X } from 'lucide-react';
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
  handleSendToCE: (actionDate: Date, reference?: string) => unknown;
  handleReturnToST: (actionDate: Date, comments: string) => unknown;
  /** Why the decision can't be taken yet (documents to read…), shown beside the disabled buttons. */
  blockedReason?: string | null;
}

export function ValidationActions({ project, handleSendToCE, handleReturnToST, blockedReason }: ValidationActionsProps) {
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

  const blockedId = 'sm-validation-blocked';

  const confirmSend = async (date: Date) => {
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
    const sent = await handleSendToCE(date, needsReference ? daoReference.trim() : undefined);
    if (sent !== false) setDaoReference('');
    return sent;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <ActionDialogWithDate
          triggerButton={
            <Button disabled={!!blockedReason} aria-describedby={blockedReason ? blockedId : undefined}>
              <Send className="mr-2 h-4 w-4" />
              Transmettre au CE pour validation
            </Button>
          }
          title="Transmettre au CE ?"
          description={`Le DAO sera envoyé au ${CE_FULL_NAME} pour validation. Assurez-vous que les corrections du ST ont été intégrées.`}
          onConfirm={date => confirmSend(date)}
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

        <ActionDialogWithDate
          triggerButton={
            <Button variant="outline" disabled={!!blockedReason} aria-describedby={blockedReason ? blockedId : undefined}>
              <X className="mr-2 h-4 w-4" />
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
      </div>
      {blockedReason && (
        <p id={blockedId} role="status" className="flex items-center gap-2 text-sm font-medium text-warning-text">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {blockedReason}
        </p>
      )}
    </div>
  );
}
