/**
 * DEV-ONLY helpers for reverting a DAO to an earlier stage.
 *
 * The normal forward transitions set stage-specific flags/data (e.g. publishing
 * sets `dao.isPublished`). A naive stage rollback that only rewrites `stage`
 * leaves those flags stale, putting the UI gates in a contradictory state
 * (e.g. landing on READY_FOR_PUBLICATION while `isPublished` is still true).
 */

import { PROJECT_STAGES } from '@/lib/types';
import type { Project, ProjectStage } from '@/lib/types';

const STAGE_ORDER: ProjectStage[] = Object.values(PROJECT_STAGES) as ProjectStage[];

/**
 * Clear the flags/data that were set by stages AT OR AFTER `targetStage`, so the
 * DAO is internally consistent after a dev revert. Scoped to DAO-phase flags +
 * lot awards/markets; later-phase sub-state (execution/payment) is reset too when
 * reverting that far back.
 */
export function resetFlagsForStage(project: Project, targetStage: ProjectStage): Project {
  const targetIndex = STAGE_ORDER.indexOf(targetStage);
  const before = (stage: ProjectStage) => targetIndex < STAGE_ORDER.indexOf(stage);

  const dao = { ...project.dao };

  // `daoSigned` is set during READY_FOR_PUBLICATION → stale if we land before it.
  if (before(PROJECT_STAGES.READY_FOR_PUBLICATION)) dao.daoSigned = false;
  // `isPublished` / `commissionTransmission` are set at the publication→tendering
  // handoff → stale if we land before TENDERING.
  if (before(PROJECT_STAGES.TENDERING)) {
    dao.isPublished = false;
    dao.commissionTransmission = false;
  }
  // Lot awards happen in AWARDING → clear if we land at or before TENDERING.
  if (before(PROJECT_STAGES.AWARDING)) {
    dao.lots = dao.lots.map(lot => ({ ...lot, awardedBidId: undefined }));
  }

  const next: Project = { ...project, dao };

  // Markets are created when lots are awarded (→ CONTRACTING) → drop if reverting
  // before AWARDING. Execution/payment belong to later phases.
  if (before(PROJECT_STAGES.AWARDING)) next.markets = [];
  if (before(PROJECT_STAGES.EXECUTION)) next.execution = undefined;
  if (before(PROJECT_STAGES.LIQUIDATION)) next.payment = undefined;

  return next;
}
