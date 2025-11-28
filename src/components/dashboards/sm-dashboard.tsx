
'use client';

import type { User, ProjectStage } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { ProjectCard } from '@/components/shared/project-card';
import { Card, CardContent } from '@/components/ui/card';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { DashboardSkeleton } from '@/components/ui/loading-skeletons/dashboard-skeleton';
import { useDirectionStore } from '@/stores/direction-store';
import { ScrollArea } from '@/components/ui/scroll-area';
import { PROJECT_STAGES } from '@/lib/organization';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import { SmDelayAlert } from './sm-delay-alert';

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
  return <DashboardSkeleton sections={3} />;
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
  const [searchTerm, setSearchTerm] = useState('');

  const filteredProjects = allProjects.filter(p => p.directionId === user.directionId);
  
  // Filter projects based on search term
  const searchFilteredProjects = useMemo(() => {
    if (!searchTerm) return filteredProjects;
    
    const term = searchTerm.toLowerCase().trim();
    return filteredProjects.filter(project => 
      project.name?.toLowerCase().includes(term) ||
      project.dao?.reference?.toLowerCase().includes(term) ||
      project.dao?.title?.toLowerCase().includes(term)
    );
  }, [filteredProjects, searchTerm]);

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  
  // Create a string with all direction names
  const allDirectionNames = useMemo(() => {
    return directions.map(dir => directionAbbrMap.get(dir.id) || dir.name).join(', ');
  }, [directions, directionAbbrMap]);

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
      if (emblaApi) {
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
      {/* Delay Alert for SM Users */}
      <SmDelayAlert projects={filteredProjects} />
      
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Kanban des Projets ({allDirectionNames})</h2>
          <p className="text-muted-foreground">Orchestrez le cycle de vie des appels d'offres pour toutes les directions.</p>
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

      {/* Search Input - Refactored for better UI/UX */}
      <div className="relative max-w-md">
        <div className="relative">
          <Input
            placeholder="Rechercher par référence, titre ou nom de projet..."
            className="pl-4 pr-4 py-2 w-full rounded-md border border-input bg-background text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Rechercher des projets"
          />
          {searchTerm && (
            <button
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors duration-200"
              onClick={() => setSearchTerm('')}
              aria-label="Effacer la recherche"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <div className="overflow-hidden cursor-grab active:cursor-grabbing" ref={emblaRef}>
          <div className="flex space-x-6 py-4">
            {columns.map(column => {
              const columnProjects = searchFilteredProjects.filter(p => column.stages.includes(p.stage));
              return (
                <div key={column.title} className="flex-shrink-0 w-[320px] flex flex-col">
                  <div className="flex items-center mb-3 px-1">
                    <h3 className="font-semibold text-lg">{column.title}</h3>
                    <span className="ml-2 inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-sm">
                      {columnProjects.length}
                    </span>
                  </div>
                  <Card className="bg-muted/20 flex-1">
                    <style>
                      {`[data-radix-scroll-area-viewport] > div {
                          display: block !important;
                          width: 100% !important;
                          min-width: 100% !important;
                        }`}
                    </style>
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
        <div className="absolute top-0 bottom-0 left-0 w-3 bg-gradient-to-r from-background to-transparent pointer-events-none" />
        <div className="absolute top-0 bottom-0 right-0 w-3 bg-gradient-to-l from-background to-transparent pointer-events-none" />
      </div>
    </div>
  )
}
