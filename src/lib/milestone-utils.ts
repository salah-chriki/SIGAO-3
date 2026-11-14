import { addDays, differenceInCalendarDays } from 'date-fns';
import type { HistoryEvent } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';

// AO-level milestones (before market creation)
export type AoMilestone = "Date d’ouverture" | "Date d’achèvement";

// Market-level milestones (per market)
export type MarketMilestone =
  | "Date d’approbation"
  | 'Date de visa'
  | "Date de notification d’approbation"
  | "Date d’enregistrement du marché"
  | 'Date de commencement des travaux';

export const AO_MILESTONE_ACTION_MAP: Record<AoMilestone, string | null> = {
  "Date d’ouverture": HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
  "Date d’achèvement": HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
};

export const MARKET_MILESTONE_ACTION_MAP: Record<MarketMilestone, string | null> = {
  "Date d’approbation": HISTORY_ACTIONS.MARKET_APPROVED_SM,
  'Date de visa': HISTORY_ACTIONS.MARKET_VISA_SM,
  "Date de notification d’approbation": HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER,
  "Date d’enregistrement du marché": HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED,
  'Date de commencement des travaux': HISTORY_ACTIONS.SERVICE_ORDER_ISSUED,
};

/**
 * Find actual event date for AO-level milestones
 */
/** The fields of a history entry the milestone dates are read from */
type MilestoneEvent = Pick<HistoryEvent, 'action' | 'timestamp' | 'actionDate' | 'marketId'>;

export function findEventDateForAo(history: MilestoneEvent[], actionString: string | null): Date | null {
  if (!actionString) return null;
  const event = history.find(h => h.action.includes(actionString));
  return event ? new Date(formatDateTime(event.actionDate ?? event.timestamp)) : null;
}

/**
 * Find actual event date for market-level milestones
 */
export function findEventDateForMarket(
  history: MilestoneEvent[],
  actionString: string | null,
  marketId: string
): Date | null {
  if (!actionString) return null;
  const event = history.find(h => h.action.includes(actionString) && h.marketId === marketId);
  return event ? new Date(formatDateTime(event.actionDate ?? event.timestamp)) : null;
}

/**
 * Timeline item structure for milestone tracking
 */
export interface TimelineMilestone {
  label: string;
  plannedDate: Date | null;
  originalDate?: Date | null;
  actualDate: Date | null;
  delay?: number | null;
}

/**
 * Process timeline steps with delay cascading
 * When a step is completed late/early, subsequent steps are shifted accordingly
 */
export function processTimelineSteps(
  steps: TimelineMilestone[],
  initialDelay: number = 0
): { items: TimelineMilestone[]; finalDelay: number } {
  let currentDelay = initialDelay;

  const processedSteps = steps.map(step => {
    // Store original date before adjustment
    const originalDate = step.plannedDate;

    // If we have a planned date, shift it by the accumulated delay
    const adjustedPlannedDate = step.plannedDate ? addDays(step.plannedDate, currentDelay) : null;

    // If we have an actual date, recalculate the delay for future steps
    if (step.actualDate && step.plannedDate) {
      const diffFromOriginal = differenceInCalendarDays(step.actualDate, step.plannedDate);
      currentDelay = diffFromOriginal;
    }

    // Calculate delay for display
    const delay =
      step.actualDate && adjustedPlannedDate ? differenceInCalendarDays(step.actualDate, adjustedPlannedDate) : null;

    return {
      ...step,
      plannedDate: adjustedPlannedDate,
      originalDate,
      delay,
    };
  });

  return { items: processedSteps, finalDelay: currentDelay };
}

/**
 * Get awarded bid amount for a market
 */
export function getMarketAwardedAmount(
  lots: Array<{ bids?: Array<{ id?: string; amount: number }>; awardedBidId?: string }>
): number {
  return lots.reduce((sum, lot) => {
    const awardedBid = lot.bids?.find(b => b.id === lot.awardedBidId);
    return sum + (awardedBid?.amount || 0);
  }, 0);
}

/**
 * Get budget for a market - uses awarded bid if available, falls back to estimated budget
 */
export function getMarketBudget(
  lots: Array<{ bids?: Array<{ id?: string; amount: number }>; awardedBidId?: string; estimatedBudget?: number }>
): number {
  return lots.reduce((sum, lot) => {
    const awardedBid = lot.bids?.find(b => b.id === lot.awardedBidId);
    return sum + (awardedBid?.amount || lot.estimatedBudget || 0);
  }, 0);
}
