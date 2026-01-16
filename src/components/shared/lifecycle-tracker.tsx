
'use client';

import { cn } from '@/lib/utils';
import type { ProjectStage, HistoryEvent } from '@/lib/types';
import { CheckCircle, CircleDotDashed, Circle, ChevronRight } from 'lucide-react';
import React, { useMemo } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { STAGES, STAGE_DISPLAY_NAMES, PROJECT_STAGES } from '@/lib/organization';

interface LifecycleTrackerProps {
    currentStage: ProjectStage;
    history: HistoryEvent[];
    variant?: 'full' | 'compact';
}

const PHASES: { title: string; stages: ProjectStage[]; colorClass: string; borderColorClass: string; textColorClass: string; }[] = [
    { title: 'Préparation de l\'appel d\'offres', stages: [PROJECT_STAGES.ELABORATION, PROJECT_STAGES.VALIDATION_SM, PROJECT_STAGES.VALIDATION_CE, PROJECT_STAGES.READY_FOR_PUBLICATION], colorClass: 'bg-phase-preparation/5', borderColorClass: 'border-phase-preparation/50', textColorClass: 'text-phase-preparation' },
    { title: 'Passation Marché', stages: [PROJECT_STAGES.TENDERING, PROJECT_STAGES.AWARDING, PROJECT_STAGES.CONTRACTING], colorClass: 'bg-phase-passation/5', borderColorClass: 'border-phase-passation/50', textColorClass: 'text-phase-passation' },
    { title: 'Exécution', stages: [PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION], colorClass: 'bg-phase-execution/10', borderColorClass: 'border-phase-execution/50', textColorClass: 'text-phase-execution' },
    { title: 'Paiement & Clôture', stages: [PROJECT_STAGES.LIQUIDATION, PROJECT_STAGES.CLOSED], colorClass: 'bg-phase-payment/5', borderColorClass: 'border-phase-payment/50', textColorClass: 'text-phase-payment' }
];

export function LifecycleTracker({ currentStage, history, variant = 'full' }: LifecycleTrackerProps) {
    const currentStageIndex = STAGES.indexOf(currentStage);

    if (variant === 'compact') {
        const prevStage = currentStageIndex > 0 ? STAGES[currentStageIndex - 1] : null;
        const nextStage = currentStageIndex < STAGES.length - 1 ? STAGES[currentStageIndex + 1] : null;

        const stageText = (stage: ProjectStage) => stage === 'CLOSED' ? 'Terminé' : STAGE_DISPLAY_NAMES[stage];
        const isCompleted = currentStage === 'CLOSED';

        if (isCompleted) {
            return (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground w-full overflow-hidden">
                    <CheckCircle className="h-4 w-4 text-success shrink-0" />
                    <span className="font-bold text-success truncate">{stageText(currentStage)}</span>
                </div>
            )
        }

        return (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground w-full">
                {prevStage && (
                    <>
                        <CheckCircle className="h-3 w-3 text-success shrink-0" />
                        <span className="truncate">{stageText(prevStage)}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-border" />
                    </>
                )}
                <CircleDotDashed className="h-3 w-3 text-primary shrink-0 animate-spin" />
                <span className="font-bold text-primary truncate">{stageText(currentStage)}</span>
                {nextStage && (
                    <>
                        <ChevronRight className="h-4 w-4 shrink-0 text-border" />
                        <Circle className="h-3 w-3 shrink-0" />
                        <span className="truncate">{stageText(nextStage)}</span>
                    </>
                )}
            </div>
        );
    }

    // Full variant logic
    const stageDates = useMemo(() => {
        const dates = new Map<ProjectStage, { start?: Date, end?: Date }>();
        history.forEach(event => {
            if (event.stage) {
                if (!dates.has(event.stage)) {
                    dates.set(event.stage, {});
                }
                const entry = dates.get(event.stage)!;
                if (event.actionDate && !entry.start) {
                    entry.start = new Date(event.actionDate);
                }
                if (event.endDate) {
                    entry.end = new Date(event.endDate);
                }
            }
        });
        return dates;
    }, [history]);

    return (
        <div className="flex items-stretch justify-between gap-2 overflow-x-auto p-1 -mx-1">
            {PHASES.map((phase, phaseIndex) => {
                const phaseStagesIndices = phase.stages.map(s => STAGES.indexOf(s));
                const isPhaseActive = phaseStagesIndices.includes(currentStageIndex);
                const isPhaseCompleted = Math.max(...phaseStagesIndices) < currentStageIndex;

                const phaseDates = phase.stages
                    .map(stage => stageDates.get(stage)?.start)
                    .filter((date): date is Date => !!date);

                const phaseEndDates = phase.stages
                    .map(stage => stageDates.get(stage)?.end)
                    .filter((date): date is Date => !!date);

                let dateRange = '';
                if (phaseDates.length > 0) {
                    const startDate = new Date(Math.min(...phaseDates.map(d => d.getTime())));
                    dateRange = format(startDate, 'dd MMM yyyy', { locale: fr });

                    if (isPhaseCompleted && phaseEndDates.length > 0) {
                        const endDate = new Date(Math.max(...phaseEndDates.map(d => d.getTime())));
                        if (startDate.getTime() !== endDate.getTime()) {
                            dateRange += ` - ${format(endDate, 'dd MMM yyyy', { locale: fr })}`;
                        }
                    } else if (isPhaseActive) {
                        dateRange += ` - en cours`;
                    }
                }


                return (
                    <React.Fragment key={phase.title}>
                        <div className={cn(
                            "flex-1 min-w-[280px] p-4 rounded-xl border",
                            isPhaseActive ? phase.borderColorClass : 'border-border',
                            isPhaseCompleted ? 'bg-success/5' : phase.colorClass,
                        )}>
                            <p className={cn(
                                "font-bold",
                                isPhaseActive ? phase.textColorClass : isPhaseCompleted ? "text-success" : "text-muted-foreground"
                            )}>{phase.title}</p>
                            <p className="text-xs text-muted-foreground">{dateRange || "À venir"}</p>
                            <ul className="mt-4 space-y-3">
                                {phase.stages.map(stage => {
                                    const stageIndex = STAGES.indexOf(stage);
                                    const isCompleted = stageIndex < currentStageIndex;
                                    const isActive = stage === currentStage;
                                    const stageEndDate = stageDates.get(stage)?.end;
                                    const stageText = stage === 'CLOSED' ? 'Terminé' : STAGE_DISPLAY_NAMES[stage];

                                    const Icon = isActive ? CircleDotDashed : isCompleted ? CheckCircle : Circle;
                                    const iconColor = isActive ? "text-primary animate-spin" : isCompleted ? "text-success" : "text-muted-foreground/30";
                                    const textColor = isActive ? "text-primary font-bold" : !isCompleted ? "text-muted-foreground" : "";

                                    return (
                                        <li key={stage} className="flex justify-between items-center text-sm">
                                            <div className={cn("flex items-center gap-2", textColor)}>
                                                <Icon className={cn("w-4 h-4", iconColor)} />
                                                {stageText}
                                            </div>
                                            {stageEndDate && isCompleted && (
                                                <span className="text-xs text-muted-foreground font-mono">
                                                    {format(stageEndDate, 'dd/MM/yy')}
                                                </span>
                                            )}
                                        </li>
                                    )
                                })}
                            </ul>
                        </div>
                        {phaseIndex < PHASES.length - 1 && (
                            <ChevronRight className="w-5 h-5 text-muted-foreground/50 self-center shrink-0" />
                        )}
                    </React.Fragment>
                )
            })}
        </div>
    );
}
