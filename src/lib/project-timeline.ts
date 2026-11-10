import type { Market, Project } from '@/lib/types';
import { getProjectLaunchDateInfo } from '@/lib/launch-date';
import { calculateTimelineDates, getDelayInfo } from '@/lib/timeline-logic';
import {
  AO_MILESTONE_ACTION_MAP,
  MARKET_MILESTONE_ACTION_MAP,
  findEventDateForAo,
  findEventDateForMarket,
  getMarketBudget,
  processTimelineSteps,
  type TimelineMilestone,
} from '@/lib/milestone-utils';

/**
 * The DAO's provisional vs actual schedule, built once for the "Échéancier" tab and for the tab bar's late-milestone
 * counter, so both always agree. Planned dates cascade: a milestone reached early or late shifts the next ones
 * (processTimelineSteps); `originalDate` keeps the date first planned.
 */

export type MilestoneStatus = 'not_required' | 'done_early' | 'done_on_time' | 'done_late' | 'overdue' | 'upcoming';

export interface ScheduleMilestone extends TimelineMilestone {
  status: MilestoneStatus;
  /** Days: late (> 0) or early (< 0) for a reached milestone, overdue days, or days left for an upcoming one */
  days: number | null;
}

export interface MarketSchedule {
  market: Market;
  /** The market's reference, or "Marché n" when it has none yet */
  label: string;
  milestones: ScheduleMilestone[];
}

export interface ProjectSchedule {
  launchDate: Date | null;
  fromCeValidation: boolean;
  /** Null when there is no launch date: nothing can be planned yet */
  ao: ScheduleMilestone[] | null;
  markets: MarketSchedule[];
}

/** A reached milestone up to this many days late is "slightly late" (warning), beyond it is "late" (danger) */
export const SLIGHT_DELAY_DAYS = 7;

function withStatus(item: TimelineMilestone, now: Date): ScheduleMilestone {
  const { type, delay } = getDelayInfo(item.plannedDate, item.actualDate, now);
  switch (type) {
    case 'non_requis':
      return { ...item, status: 'not_required', days: null };
    case 'completed':
      if (delay === null || delay === 0) return { ...item, status: 'done_on_time', days: 0 };
      return { ...item, status: delay < 0 ? 'done_early' : 'done_late', days: delay };
    case 'overdue':
      return { ...item, status: 'overdue', days: delay };
    case 'pending':
      return { ...item, status: 'upcoming', days: delay };
  }
}

export function marketLabel(market: Pick<Market, 'reference'>, index: number) {
  return market.reference || `n° ${index + 1} (référence à venir)`;
}

export function buildProjectSchedule(project: Project, now: Date = new Date()): ProjectSchedule {
  const { launchDate, fromCeValidation } = getProjectLaunchDateInfo(project);
  const history = project.history ?? [];
  if (!launchDate) return { launchDate, fromCeValidation, ao: null, markets: [] };

  const totalBudget = (project.dao.lots ?? []).reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);
  const aoDates = calculateTimelineDates(launchDate, totalBudget, 0);
  const { items: aoItems, finalDelay: aoDelay } = processTimelineSteps(
    [
      {
        label: 'Ouverture des plis',
        plannedDate: aoDates.dateOuverture,
        actualDate: findEventDateForAo(history, AO_MILESTONE_ACTION_MAP['Date d’ouverture']),
      },
      {
        label: 'Achèvement (jugement définitif)',
        plannedDate: aoDates.dateAchevement,
        actualDate: findEventDateForAo(history, AO_MILESTONE_ACTION_MAP['Date d’achèvement']),
      },
    ],
    0
  );

  const markets = (project.markets ?? [])
    .filter(market => market.stage !== 'CLOSED')
    .map((market, index) => {
      const marketId = market.id || '';
      const dates = calculateTimelineDates(launchDate, totalBudget, getMarketBudget(market.lots));
      const at = (action: string | null) => findEventDateForMarket(history, action, marketId);
      const { items } = processTimelineSteps(
        [
          {
            label: 'Approbation',
            plannedDate: dates.dateApprobation,
            actualDate: at(MARKET_MILESTONE_ACTION_MAP['Date d’approbation']),
          },
          { label: 'Visa', plannedDate: dates.dateVisa, actualDate: at(MARKET_MILESTONE_ACTION_MAP['Date de visa']) },
          {
            label: 'Notification de l’approbation',
            plannedDate: dates.dateNotification,
            actualDate: at(MARKET_MILESTONE_ACTION_MAP['Date de notification d’approbation']),
          },
          {
            label: 'Enregistrement du marché',
            plannedDate: dates.dateEnregistrement,
            actualDate: at(MARKET_MILESTONE_ACTION_MAP['Date d’enregistrement du marché']),
          },
          {
            label: 'Commencement des travaux',
            plannedDate: dates.dateCommencement,
            actualDate: at(MARKET_MILESTONE_ACTION_MAP['Date de commencement des travaux']),
          },
        ],
        aoDelay
      );
      return { market, label: marketLabel(market, index), milestones: items.map(item => withStatus(item, now)) };
    });

  return { launchDate, fromCeValidation, ao: aoItems.map(item => withStatus(item, now)), markets };
}

/** Every milestone of the schedule, AO first then each market's */
export function allMilestones(schedule: ProjectSchedule): ScheduleMilestone[] {
  return [...(schedule.ao ?? []), ...schedule.markets.flatMap(m => m.milestones)];
}

/** Milestones whose planned date has passed without being reached */
export function overdueCount(schedule: ProjectSchedule): number {
  return allMilestones(schedule).filter(m => m.status === 'overdue').length;
}
