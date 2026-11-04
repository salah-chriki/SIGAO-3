'use client';

import { DaoWorkspace } from './dao-workspace';
import type { Project, User, UserRole } from '@/lib/types';
import { UserCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { DaoDetails } from './dao-details';
import { AoActors } from './ao-actors';
import { useMemo } from 'react';
import { PROJECT_STAGES, CE_FULL_NAME, isClosedUnsuccessful } from '@/lib/organization';
import { hasUserPermission } from '@/lib/user-permissions';

interface AdminDaoViewProps {
  project: Project;
  user: User; // The admin user
}

export default function AdminDaoView({ project, user }: AdminDaoViewProps) {
  const pendingActionInfo = useMemo(() => {
    if (project.stage === PROJECT_STAGES.CLOSED) {
      return {
        actionDescription: isClosedUnsuccessful(project.history)
          ? "Appel d'offres déclaré infructueux : le dossier est clôturé sans attribution."
          : 'Ce projet est terminé et archivé.',
        responsibleUser: null,
      };
    }

    let responsibleRole: UserRole | undefined;
    let actionDescription = "Le projet est en attente d'une action.";

    switch (project.stage) {
      case PROJECT_STAGES.ELABORATION:
        responsibleRole = 'ST';
        actionDescription = `Le projet est en cours d'élaboration ou de révision par le Service Technique.`;
        break;
      case PROJECT_STAGES.VALIDATION_SM:
        responsibleRole = 'SM';
        actionDescription = `Le projet est en attente de validation par le Service Marché.`;
        break;
      case PROJECT_STAGES.VALIDATION_CE:
        responsibleRole = 'CE';
        actionDescription = `Le projet est en attente d'évaluation par le ${CE_FULL_NAME}.`;
        break;
      case PROJECT_STAGES.VALIDATION_ESTIMATION_SB:
        responsibleRole = 'SB';
        actionDescription = `Le projet est en attente de validation de l'estimation par le Service Budgétaire.`;
        break;
      case PROJECT_STAGES.READY_FOR_PUBLICATION:
      case PROJECT_STAGES.TENDERING:
      case PROJECT_STAGES.AWARDING:
        responsibleRole = 'SM';
        actionDescription = `Le projet est en attente d'une action du Service Marché.`;
        break;
      case PROJECT_STAGES.CONTRACTING: {
        // The contracting steps run in a fixed per-market order (see the SM
        // checklist in sm-dao-actions/contracting-actions.tsx):
        //   Titulaire (SM) -> Signature Technique (ST) -> Approbation Marché (SM)
        //   -> Engagement Budgétaire (SB) -> Notification/Remise/Caution/OS (SM).
        // For each market we find the first step not yet done and take its role.
        // Markets/lots may sit at different steps, so we report every blocking role.
        const contractingMarkets = project.markets?.filter(m => m.stage === PROJECT_STAGES.CONTRACTING) ?? [];
        const stepMessages: Record<'ST' | 'SB' | 'SM', string> = {
          ST: `Le projet est en attente de signature(s) technique(s).`,
          SB: `Le projet est en attente d'approbation(s) budgétaire(s).`,
          SM: `Le projet est en attente des actions de contractualisation.`,
        };
        const blockingRoleForMarket = (m: (typeof contractingMarkets)[number]): 'ST' | 'SB' | 'SM' => {
          const c = m.contract;
          if (!c?.signedByHolder) return 'SM'; // Signature du Titulaire
          if (!c?.signedByST) return 'ST'; // Signature Technique
          if (!c?.marketApproved) return 'SM'; // Approbation Marché
          if (!c?.budgetApproved) return 'SB'; // Engagement Budgétaire
          return 'SM'; // Visa / Notification / Remise / Caution / OS
        };
        const pendingRoles = new Set<'ST' | 'SB' | 'SM'>();
        for (const m of contractingMarkets) {
          pendingRoles.add(blockingRoleForMarket(m));
        }
        // Keep a stable, sequence-ordered output regardless of Set insertion order.
        const orderedRoles = (['ST', 'SB', 'SM'] as const).filter(r => pendingRoles.has(r));
        if (orderedRoles.length > 0) {
          responsibleRole = orderedRoles.join(', ') as UserRole;
          actionDescription = orderedRoles.map(r => stepMessages[r]).join(' ');
        }
        break;
      }
      case PROJECT_STAGES.EXECUTION:
        if (project.execution?.status === 'En cours' || project.execution?.status === 'Suspendu') {
          responsibleRole = 'ST';
          actionDescription = `Le projet est en cours d'exécution par le prestataire. Le ST doit demander la réception une fois le travail terminé.`;
        }
        break;
      case PROJECT_STAGES.RECEPTION:
        responsibleRole = 'ST';
        actionDescription = `Le projet est en attente des actions de réception par le Service Technique.`;
        break;
      case PROJECT_STAGES.LIQUIDATION:
        if (project.payment?.status === 'En examen SOR') {
          responsibleRole = 'SOR';
          actionDescription = `Le dossier de paiement est en attente d'examen.`;
        } else if (project.payment?.status === 'En examen TP') {
          responsibleRole = 'TP';
          actionDescription = `Le dossier de paiement est en attente d'approbation finale.`;
        } else {
          responsibleRole = 'SM';
          actionDescription = `Le projet est en attente des actions de liquidation.`;
        }
        break;
      default:
        actionDescription = "Aucune action n'est requise pour le moment.";
    }

    return { actionDescription, responsibleRole };
  }, [project]);

  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');

  return (
    <DaoWorkspace
      project={project}
      user={user}
      showHistory={canViewHistory}
      details={
        <>
          <DaoDetails project={project} user={user} canEditDocuments={false}>
            <Alert variant="default" className="bg-primary/5 border-primary/20 mt-6">
              <UserCheck className="h-4 w-4" />
              <AlertTitle>Action en Attente</AlertTitle>
              <AlertDescription>
                {pendingActionInfo.actionDescription}
                {pendingActionInfo.responsibleRole && (
                  <p className="mt-2">
                    Responsable: <span className="font-semibold">{pendingActionInfo.responsibleRole}</span>
                  </p>
                )}
              </AlertDescription>
            </Alert>
          </DaoDetails>
        </>
      }
      extraTabs={[{ value: 'actors', label: 'Les acteurs', content: <AoActors project={project} /> }]}
    />
  );
}
