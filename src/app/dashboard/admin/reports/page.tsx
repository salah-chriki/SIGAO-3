'use client';

import { redirect } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import React from 'react';
import { ArrowUpDown, Clock, ListChecks, Percent, FileText, Printer } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { addDays, differenceInDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Project, HistoryEvent } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { useDirectionStore } from '@/stores/direction-store';
import { HISTORY_ACTIONS } from '@/lib/organization';

type Milestone = "Date d'ouverture" | "Date d'achèvement" | "Date d'approbation" | "Date de visa" | "Date de notification d'approbation" | "Date d'enregistrement du marché" | "Date de commencement des travaux";

type MilestoneDelayInfo = {
  projectId: string;
  projectName: string;
  milestone: Milestone;
  plannedDate: Date | null;
  actualDate: Date | null;
  delay: number | null;
};

const KpiCard = ({ title, value, icon: Icon, description }: { title: string; value: string | number; icon: React.ElementType; description?: string }) => (
    <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
            <Icon className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
            <div className="text-2xl font-bold">{value}</div>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </CardContent>
    </Card>
);


const MILESTONE_ACTION_MAP: Record<Milestone, string | null> = {
    "Date d'ouverture": HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
    "Date d'achèvement": HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
    "Date d'approbation": HISTORY_ACTIONS.MARKET_APPROVED_SM,
    "Date de visa": HISTORY_ACTIONS.BUDGET_REJECTED,
    "Date de notification d'approbation": HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER,
    "Date d'enregistrement du marché": null,
    "Date de commencement des travaux": HISTORY_ACTIONS.SERVICE_ORDER_ISSUED
};

const MILESTONE_ORDER: Milestone[] = [
  "Date d'ouverture",
  "Date d'achèvement",
  "Date d'approbation",
  "Date de visa",
  "Date de notification d'approbation",
  "Date d'enregistrement du marché",
  "Date de commencement des travaux"
];

function findEventDate(history: HistoryEvent[], actionString: string | null): Date | null {
    if (!actionString) return null;
    const event = history.find(h => h.action.includes(actionString));
    return event ? new Date(event.actionDate ?? event.timestamp) : null;
}

export default function MilestoneDelayReportPage() {
    const { projects } = useProjectStore();
    const { directions: allDirections } = useDirectionStore();
    const directionMap = useMemo(() => new Map(allDirections.map(d => [d.id, d.abbreviation])), [allDirections]);


    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'delay', direction: 'desc'});
    const [directionFilter, setDirectionFilter] = useState<string>('all');
    const [daoFilter, setDaoFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all'); 
    
    const projectsWithLaunchDate = useMemo(() => projects.filter(p => p.dao.expectedLaunchDate), [projects]);

    const directionsForFilter = useMemo(() => {
        const usedDirectionIds = new Set(projectsWithLaunchDate.map(p => p.directionId));
        return allDirections.filter(d => usedDirectionIds.has(d.id));
    }, [projectsWithLaunchDate, allDirections]);
    
    const availableDaos = useMemo(() => {
        const filtered = directionFilter === 'all'
            ? projectsWithLaunchDate
            : projectsWithLaunchDate.filter(p => p.directionId === directionFilter);
        return ['all', ...Array.from(new Set(filtered.map(p => p.id)))];
    }, [projectsWithLaunchDate, directionFilter]);
    
    const daoMap = useMemo(() => new Map(projectsWithLaunchDate.map(p => [p.id, p.name])), [projectsWithLaunchDate]);

    useEffect(() => {
        setDaoFilter('all');
    }, [directionFilter]);

    const delayData: MilestoneDelayInfo[] = useMemo(() => {
        const allMilestones: MilestoneDelayInfo[] = [];

        projectsWithLaunchDate.forEach(project => {
            if (!project.dao.expectedLaunchDate) return;
            const launchDate = new Date(project.dao.expectedLaunchDate);
            const budget = project.dao.estimatedBudget;
            
            const nbrJoursOuverture = budget < 2000000 ? 21 : 40;
            const dateOuverture = addDays(launchDate, nbrJoursOuverture);
            const dateAchevement = addDays(dateOuverture, 15);
            const dateApprobation = addDays(dateOuverture, 60);
    
            const visaRequired = budget >= 1000000;
            const dateVisa = visaRequired ? addDays(dateApprobation, 20) : null;
            
            const dateNotification = dateVisa ?? dateApprobation;
            const dateEnregistrement = addDays(dateNotification, 10);
            const dateCommencement = addDays(dateEnregistrement, 10);

            const actualDates: Record<Milestone, Date | null> = {
              "Date d'ouverture": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'ouverture"]),
              "Date d'achèvement": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'achèvement"]),
              "Date d'approbation": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'approbation"]),
              "Date de visa": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de visa"]),
              "Date de notification d'approbation": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de notification d'approbation"]),
              "Date d'enregistrement du marché": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'enregistrement du marché"]),
              "Date de commencement des travaux": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de commencement des travaux"]),
            }
            
            const plannedDates: Record<Milestone, Date | null> = {
                "Date d'ouverture": dateOuverture,
                "Date d'achèvement": dateAchevement,
                "Date d'approbation": dateApprobation,
                "Date de visa": dateVisa,
                "Date de notification d'approbation": dateNotification,
                "Date d'enregistrement du marché": dateEnregistrement,
                "Date de commencement des travaux": dateCommencement,
            }

            Object.keys(plannedDates).forEach(milestoneKey => {
                const milestone = milestoneKey as Milestone;
                const plannedDate = plannedDates[milestone];
                const actualDate = actualDates[milestone];
                
                allMilestones.push({
                  projectId: project.id,
                  projectName: project.name,
                  milestone,
                  plannedDate,
                  actualDate,
                  delay: actualDate && plannedDate ? differenceInDays(actualDate, plannedDate) : null
                });
            });
          });
          return allMilestones;
    }, [projectsWithLaunchDate]);

    const filteredDelayData = useMemo(() => {
      return delayData.filter(item => {
        const project = projectsWithLaunchDate.find(p => p.id === item.projectId);
        if (!project) return false;

        if (directionFilter !== 'all' && project.directionId !== directionFilter) return false;
        if (daoFilter !== 'all' && item.projectId !== daoFilter) return false;
        
        if (statusFilter === 'retard' && (item.delay === null || item.delay <= 0)) return false;
        if (statusFilter === 'avance' && (item.delay === null || item.delay >= 0)) return false;
        if (statusFilter === 'attente' && item.actualDate !== null) return false;
        if (statusFilter === 'non_requis' && item.plannedDate !== null) return false;
        
        return true;
      });
    }, [delayData, projectsWithLaunchDate, directionFilter, daoFilter, statusFilter]);
    
    const kpiData = useMemo(() => {
        const completedMilestones = filteredDelayData.filter(item => item.actualDate !== null);
        const delayedMilestones = completedMilestones.filter(item => item.delay! > 0);
        
        const totalDelay = delayedMilestones.reduce((acc, item) => acc + item.delay!, 0);
        const averageDelay = delayedMilestones.length > 0 ? (totalDelay / delayedMilestones.length).toFixed(1) : '0';
        
        const onTimeCount = completedMilestones.filter(item => item.delay! <= 0).length;
        const onTimeRate = completedMilestones.length > 0 ? ((onTimeCount / completedMilestones.length) * 100).toFixed(0) : '100';

        return {
            totalAnalyzed: completedMilestones.length,
            averageDelay: `${averageDelay} jours`,
            onTimeRate: `${onTimeRate}%`,
        };
    }, [filteredDelayData]);

    const groupedAndSortedData = useMemo(() => {
        const groupedByDao: Record<string, { project: Project; milestones: MilestoneDelayInfo[] }> = filteredDelayData.reduce((acc, item) => {
          const project = projectsWithLaunchDate.find(p => p.id === item.projectId);
          if (!project) return acc;
          if (!acc[item.projectId]) {
            acc[item.projectId] = { project, milestones: [] };
          }
          acc[item.projectId].milestones.push(item);
          return acc;
        }, {} as Record<string, { project: Project, milestones: MilestoneDelayInfo[] }>);
        
        let daoGroups = Object.values(groupedByDao).map(group => {
            // Build milestones in fixed order
            const milestonesInOrder = MILESTONE_ORDER
              .map(milestoneType => group.milestones.find(m => m.milestone === milestoneType))
              .filter(Boolean) as MilestoneDelayInfo[];
            return {
                projectId: group.project.id,
                projectName: group.project.name,
                estimation: group.project.dao.estimatedBudget,
                launchDate: group.project.dao.expectedLaunchDate,
                direction: directionMap.get(group.project.directionId) || group.project.directionId,
                milestones: milestonesInOrder,
                maxDelay: Math.max(...milestonesInOrder.map(m => m.delay ?? -Infinity)),
            };
        });
        
        if (sortConfig.key) {
            daoGroups.sort((a, b) => {
                let aValue: string | number;
                let bValue: string | number;

                if (sortConfig.key === 'projectName') {
                    aValue = a.projectName;
                    bValue = b.projectName;
                } else if (sortConfig.key === 'delay') {
                    const delayA = a.maxDelay === -Infinity ? -1e9 : a.maxDelay;
                    const delayB = b.maxDelay === -Infinity ? -1e9 : b.maxDelay;
                    aValue = delayA;
                    bValue = delayB;
                }
                else {
                    aValue = a.projectName;
                    bValue = b.projectName;
                }

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return daoGroups;
    }, [filteredDelayData, projectsWithLaunchDate, sortConfig, directionMap]);
  
    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
        setSortConfig({ key, direction });
    };
  
    const getDelayBadge = (delay: number | null, plannedDate: Date | null, actualDate: Date | null) => {
        if (plannedDate === null) return <Badge variant="outline">Non Requis</Badge>;
        
        if (actualDate) { // Milestone is completed
            if (delay === null) return <Badge variant="secondary">Terminé</Badge>; // Should not happen if actualDate is set, but for safety
            if (delay < 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">{`${Math.abs(delay)}j en avance`}</Badge>;
            if (delay === 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">À temps</Badge>;
            if (delay > 0 && delay <= 7) return <Badge className="bg-chart-5/20 text-chart-5 border-chart-5/40">{`${delay}j de retard`}</Badge>;
            return <Badge variant="destructive">{`${delay}j de retard`}</Badge>;
        }
        
        // Milestone is pending
        const today = new Date();
        const diff = differenceInDays(plannedDate, today);

        if (diff < 0) {
            return <Badge variant="destructive">{`En retard de ${Math.abs(diff)} j`}</Badge>;
        }
        if (diff === 0) {
            return <Badge variant="warning">Aujourd'hui</Badge>;
        }
        return <Badge variant="outline">{`Dans ${diff} j`}</Badge>;
    }
    
    const SortableHeader = ({ sortKey, children, className }: { sortKey: string; children: React.ReactNode; className?: string }) => (
        <TableHead className={cn("cursor-pointer whitespace-nowrap", className)} onClick={() => requestSort(sortKey)}>
            <div className="flex items-center gap-2">
                {children}
                {sortConfig.key === sortKey && <ArrowUpDown className="h-4 w-4" />}
            </div>
        </TableHead>
    );

    return (
        <div className="space-y-6">
             <div className="space-y-1">
                <h1 className="text-3xl md:text-4xl font-bold font-headline">Rapport sur les Délais des Jalons</h1>
                <p className="text-lg text-muted-foreground">
                    Analyse des écarts entre les dates prévisionnelles et réelles pour les étapes clés du cycle de vie des DAOs.
                </p>
            </div>
            
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <KpiCard title="Jalons Analysés" value={kpiData.totalAnalyzed} icon={ListChecks} description="Nombre total de jalons avec une date réelle." />
                <KpiCard title="Retard Moyen" value={kpiData.averageDelay} icon={Clock} description="Retard moyen pour les jalons terminés en retard." />
                <KpiCard title="Taux de Respect des Délais" value={kpiData.onTimeRate} icon={Percent} description="Pourcentage des jalons terminés à temps ou en avance." />
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Analyse Détaillée par DAO</CardTitle>
                     <CardDescription>
                        Filtrez et triez les données pour identifier les goulots d'étranglement et les performances par DAO.
                    </CardDescription>
                </CardHeader>
                <CardContent className="pt-6">
                    <div className="flex flex-col md:flex-row gap-4 justify-between items-center p-4 border rounded-lg bg-muted/50 mb-4 no-print">
                        <div className="flex flex-wrap items-center gap-4">
                             <div className="flex items-center gap-2">
                                <Label htmlFor="direction-filter">Direction</Label>
                                <Select value={directionFilter} onValueChange={setDirectionFilter}>
                                <SelectTrigger id="direction-filter" className="w-[200px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Toutes les directions</SelectItem>
                                    {directionsForFilter.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                                </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2">
                                <Label htmlFor="dao-filter">DAO</Label>
                                <Select value={daoFilter} onValueChange={setDaoFilter} disabled={availableDaos.length <= 1}>
                                <SelectTrigger id="dao-filter" className="w-[300px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {availableDaos.map(pId => <SelectItem key={pId} value={pId}>{pId === 'all' ? 'Tous les DAOs' : daoMap.get(pId)}</SelectItem>)}
                                </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2">
                                <Label htmlFor="status-filter">Statut Écart</Label>
                                <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger id="status-filter" className="w-[150px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Tous</SelectItem>
                                    <SelectItem value="retard">En retard</SelectItem>
                                    <SelectItem value="avance">En avance</SelectItem>
                                    <SelectItem value="attente">En attente</SelectItem>
                                    <SelectItem value="non_requis">Non Requis</SelectItem>
                                </SelectContent>
                                </Select>
                            </div>
                        </div>
                         <Button variant="outline" className="ml-auto" onClick={() => window.print()}>
                            <Printer className="mr-2 h-4 w-4" />
                            Imprimer
                        </Button>
                    </div>

                    <div className="border rounded-lg">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <SortableHeader sortKey="projectName" className="w-[25%]">DAO</SortableHeader>
                                    <TableHead>Estimation</TableHead>
                                    <TableHead>Lancement Prévu</TableHead>
                                    <TableHead>Direction</TableHead>
                                    <TableHead className="w-[20%]">Étape Jalon</TableHead>
                                    <TableHead>Date Prévue</TableHead>
                                    <TableHead>Date Réelle</TableHead>
                                    <SortableHeader sortKey="delay">Écart</SortableHeader>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {groupedAndSortedData.length > 0 ? (
                                    groupedAndSortedData.map((group) => (
                                    <React.Fragment key={group.projectId}>
                                        {group.milestones.map((item, milestoneIndex) => (
                                        <TableRow key={`${item.projectId}-${item.milestone}`}>
                                            {milestoneIndex === 0 && (
                                                <>
                                                <TableCell rowSpan={group.milestones.length} className="font-medium align-top bg-muted/50 border-b">
                                                    <Link href={`/daos/${group.projectId}`} className="hover:underline">{group.projectName}</Link>
                                                </TableCell>
                                                <TableCell rowSpan={group.milestones.length} className="align-top bg-muted/50 border-b whitespace-nowrap">
                                                    {group.estimation.toLocaleString('fr-FR')} MAD
                                                </TableCell>
                                                <TableCell rowSpan={group.milestones.length} className="align-top bg-muted/50 border-b whitespace-nowrap">
                                                    {group.launchDate ? format(new Date(group.launchDate), 'dd/MM/yyyy', { locale: fr }) : '-'}
                                                </TableCell>
                                                <TableCell rowSpan={group.milestones.length} className="align-top bg-muted/50 border-b">
                                                    {group.direction}
                                                </TableCell>
                                                </>
                                            )}
                                            <TableCell>{item.milestone}</TableCell>
                                            <TableCell>
                                                {item.plannedDate ? format(item.plannedDate, 'dd/MM/yyyy', { locale: fr }) : <Badge variant="outline">Non Requis</Badge>}
                                            </TableCell>
                                            <TableCell>{item.actualDate ? format(item.actualDate, 'dd/MM/yyyy', { locale: fr }) : '-'}</TableCell>
                                            <TableCell>{getDelayBadge(item.delay, item.plannedDate, item.actualDate)}</TableCell>
                                        </TableRow>
                                        ))}
                                    </React.Fragment>
                                    ))
                                ) : (
                                    <TableRow>
                                    <TableCell colSpan={8} className="h-24 text-center">
                                        Aucun DAO ne correspond aux filtres sélectionnés.
                                    </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

