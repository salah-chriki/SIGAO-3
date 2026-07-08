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

  // Advancing out of ELABORATION / VALIDATION_SM / VALIDATION_CE marks the latest
  // untreated revision as `treated` (ST submit → SM, SM validate → CE, CE validate
  // → SB). Reverting back onto one of those stages must un-treat that revision so
  // the pending demande de révision reappears. Un-treat the most-recently-treated
  // revision. Note: VALIDATION_ESTIMATION_SB is intentionally excluded — the CE→SB
  // transition treats the CE revision, and resurrecting it here would wrongly show
  // the "Validation CE : Corrections demandées" alert to the SM after a revert.
  if (
    targetStage === PROJECT_STAGES.ELABORATION ||
    targetStage === PROJECT_STAGES.VALIDATION_SM ||
    targetStage === PROJECT_STAGES.VALIDATION_CE
  ) {
    const revisions = [...(dao.revisions || [])];
    const latestTreatedIndex = revisions
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.treated === true)
      .sort((a, b) => new Date(b.r.date).getTime() - new Date(a.r.date).getTime())[0]?.i;
    if (latestTreatedIndex !== undefined) {
      revisions[latestTreatedIndex] = { ...revisions[latestTreatedIndex], treated: false };
    }
    dao.revisions = revisions;
  }

  // Reverting onto VALIDATION_ESTIMATION_SB undoes the SB's advisory action
  // (validate/réserve), which moved the DAO to READY_FOR_PUBLICATION. The réserve
  // path added an untreated `from: 'SB'` revision that is never treated — drop it
  // so the SB step starts clean on re-test.
  if (targetStage === PROJECT_STAGES.VALIDATION_ESTIMATION_SB) {
    dao.revisions = (dao.revisions || []).filter(r => !(r.from === 'SB' && r.treated === false));
  }

  // `daoSigned` is set during READY_FOR_PUBLICATION → stale if we land before it.
  if (before(PROJECT_STAGES.READY_FOR_PUBLICATION)) dao.daoSigned = false;
  // `isPublished` / `commissionTransmission` are set at the publication→tendering
  // handoff → stale if we land before TENDERING.
  if (before(PROJECT_STAGES.TENDERING)) {
    dao.isPublished = false;
    dao.commissionTransmission = false;
  }
  // Lot awards happen in AWARDING → clear if we land at or before TENDERING.
  // The award both sets `awardedBidId` and adds the winning bid to `lot.bids`
  // (manual submission in SM's award flow). Reverting before AWARDING must drop
  // both so re-testing the award starts from a clean lot. The backend PATCH
  // deletes any bid absent from the incoming `lot.bids`, so clearing it here
  // removes the bid rows from the DB.
  if (before(PROJECT_STAGES.AWARDING)) {
    dao.lots = dao.lots.map(lot => ({ ...lot, awardedBidId: undefined, bids: [] }));
  }

  const next: Project = { ...project, dao };

  // Markets are created when lots are awarded (→ CONTRACTING) → drop if reverting
  // before AWARDING. Execution/payment belong to later phases.
  if (before(PROJECT_STAGES.AWARDING)) next.markets = [];
  if (before(PROJECT_STAGES.EXECUTION)) next.execution = undefined;
  if (before(PROJECT_STAGES.LIQUIDATION)) next.payment = undefined;

  return next;
}
