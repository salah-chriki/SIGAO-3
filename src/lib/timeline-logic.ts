import { addDays, differenceInCalendarDays } from 'date-fns';

export interface TimelineDates {
    dateOuverture: Date;
    dateAchevement: Date;
    dateApprobation: Date;
    dateVisa: Date | null;
    dateNotification: Date;
    dateEnregistrement: Date;
    dateCommencement: Date;
}

/**
 * Calculates all provisional timeline dates based on business rules.
 * 
 * @param launchDate The expected launch date of the DAO
 * @param totalBudget The total estimated budget for all lots (used for AO-level rules)
 * @param marketEstimation The estimated budget for a specific market (used for Visa requirement)
 * @returns An object containing all calculated milestones
 */
export function calculateTimelineDates(
    launchDate: Date,
    totalBudget: number,
    marketEstimation: number
): TimelineDates {
    // 1. AO Level Rules
    const nbrJoursOuverture = totalBudget < 8700000 ? 21 : 40;
    const dateOuverture = addDays(launchDate, nbrJoursOuverture);
    const dateAchevement = addDays(dateOuverture, 20);

    // 2. Market Level Rules
    // Approbation is always added 15 days after Achevement
    const dateApprobation = addDays(dateAchevement, 15);

    // Visa: 15 days after Approbation if estimation >= 2.5M, otherwise not required
    const visaRequired = marketEstimation >= 2500000;
    const dateVisa = visaRequired ? addDays(dateApprobation, 15) : null;

    // Notification: 
    // - If visa required: Math.max(Approbation, Visa) -> effectively Visa since Visa = Approbation + 15
    // - If no visa: Approbation
    const dateNotification = visaRequired ? dateVisa! : dateApprobation;

    // Enregistrement: Notification + 10
    const dateEnregistrement = addDays(dateNotification, 10);

    // Commencement: Enregistrement + 10
    const dateCommencement = addDays(dateEnregistrement, 10);

    return {
        dateOuverture,
        dateAchevement,
        dateApprobation,
        dateVisa,
        dateNotification,
        dateEnregistrement,
        dateCommencement,
    };
}

/**
 * Calculates the delay badge info for a jalon
 */
export function getDelayInfo(plannedDate: Date | null, actualDate: Date | null) {
    if (plannedDate === null) return { type: 'non_requis' as const, delay: null };

    if (actualDate) {
        const delay = differenceInCalendarDays(actualDate, plannedDate);
        return { type: 'completed' as const, delay };
    }

    const today = new Date();
    const diff = differenceInCalendarDays(plannedDate, today);

    if (diff < 0) {
        return { type: 'overdue' as const, delay: Math.abs(diff) };
    }

    return { type: 'pending' as const, delay: diff };
}
