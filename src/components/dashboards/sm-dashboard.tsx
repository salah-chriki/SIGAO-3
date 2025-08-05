
'use client';

import type { User, ProjectStage } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { ProjectCard } from '@/components/shared/project-card';
import { Card, CardContent } from '@/components/ui/card';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { Skeleton } from '@/components/ui/skeleton';
import { useDirectionStore } from '@/stores/direction-store';
import { ScrollArea } from '@/components/ui/scroll-area';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';

interface SmDashboardProps {
  user: User;
}

const columns: { title: string; stages: ProjectStage[] }[] = [
    { title: "Élaboration", stages: [PROJECT_STAGES.ELABORATION] },
    { title: "Validation SM", stages: [PROJECT_STAGES.VALIDATION_SM] },
    { title: "Validation CE", stages: [PROJECT_STAGES.VALIDATION_CE] },
    { title: "Prêt pour Publication", stages: [PROJECT_STAGES.READY_FOR_PUBLICATION] },
    { title: "Appel d'Offres", stages: [PROJECT_STAGES.TENDERING] },
    { title: "Attribution", stages: [PROJECT_STAGES.AWARDING] },
    { title: "Contractualisation", stages: [PROJECT_STAGES.CONTRACTING] },
    { title: "Exécution & Réception", stages: [PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION] },
    { title: "Paiement", stages: [PROJECT_STAGES.LIQUIDATION] },
    { title: "Clôturés", stages: [PROJECT_STAGES.CLOSED] },
];

function SmDashboardSkeleton() {
    return (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
             <div>
               <Skeleton className="h-9 w-96 max-w-full" />
               <Skeleton className="h-4 w-72 max-w-full mt-2" />
             </div>
             <div className="hidden md:flex gap-2">
                <Skeleton className="h-10 w-10" />
                <Skeleton className="h-10 w-10" />
             </div>
           </div>
           <div className="flex space-x-6 p-4 overflow-hidden">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className="flex-shrink-0 w-[320px]">
                        <Skeleton className="h-7 w-40 mb-3" />
                        <Card className="bg-muted/40 h-full">
                           <CardContent className="p-4 space-y-4 min-h-[200px]">
                                <Skeleton className="h-28 w-full" />
                                <Skeleton className="h-28 w-full" />
                           </CardContent>
                        </Card>
                    </div>
                ))}
            </div>
        </div>
    )
}

export default function SmDashboard({ user }: SmDashboardProps) {
  const hasHydrated = useHasHydrated();
  const allProjects = useProjectStore((state) => state.projects);
  const { directions } = useDirectionStore();
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    containScroll: 'trimSnaps',
    dragFree: true,
  });

  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  
  const filteredProjects = allProjects.filter(p => p.directionId === user.directionId);
  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const directionName = directionAbbrMap.get(user.directionId || '') || user.directionId;

  const scrollPrev = useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);
    return () => {
        if(emblaApi) {
          emblaApi.off('select', onSelect);
          emblaApi.off('reInit', onSelect);
        }
    };
  }, [emblaApi, onSelect]);

  if (!hasHydrated) {
    return <SmDashboardSkeleton />;
  }

  return (
    <div className="space-y-4">
       <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold tracking-tight font-headline">Kanban des Projets ({directionName})</h2>
            <p className="text-muted-foreground">Orchestrez le cycle de vie des appels d'offres pour votre direction.</p>
          </div>
          <div className="hidden md:flex gap-2">
             <Button variant="outline" size="icon" onClick={scrollPrev} disabled={!canScrollPrev}>
                <ChevronLeft className="h-4 w-4" />
                <span className="sr-only">Précédent</span>
            </Button>
            <Button variant="outline" size="icon" onClick={scrollNext} disabled={!canScrollNext}>
                <ChevronRight className="h-4 w-4" />
                <span className="sr-only">Suivant</span>
            </Button>
          </div>
        </div>
        
        <div className="relative">
            <div className="overflow-hidden cursor-grab active:cursor-grabbing" ref={emblaRef}>
                <div className="flex space-x-6 py-4">
                    {columns.map(column => {
                    const columnProjects = filteredProjects.filter(p => column.stages.includes(p.stage));
                    return (
                        <div key={column.title} className="flex-shrink-0 w-[320px] flex flex-col">
                        <div className="flex items-center mb-3 px-1">
                            <h3 className="font-semibold text-lg">{column.title}</h3>
                            <span className="ml-2 inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-sm">
                                {columnProjects.length}
                            </span>
                        </div>
                        <Card className="bg-muted/20 flex-1">
                          <ScrollArea className="h-[600px] w-full">
                            <CardContent className="p-4 space-y-4">
                            {columnProjects.length > 0 ? (
                                columnProjects.map(project => (
                                    <ProjectCard 
                                      key={project.id} 
                                      project={project} 
                                    />
                                ))
                            ) : (
                                <div className="flex items-center justify-center h-40 border-2 border-dashed rounded-lg">
                                    <p className="text-sm text-muted-foreground p-4 text-center">Aucun projet à ce stade.</p>
                                </div>
                            )}
                            </CardContent>
                          </ScrollArea>
                        </Card>
                        </div>
                    );
                    })}
                </div>
            </div>
            <div className="absolute top-0 bottom-0 left-0 w-8 bg-gradient-to-r from-background to-transparent pointer-events-none" />
            <div className="absolute top-0 bottom-0 right-0 w-8 bg-gradient-to-l from-background to-transparent pointer-events-none" />
        </div>
    </div>
  )
}
