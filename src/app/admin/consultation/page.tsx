'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList, Download, Flag, Inbox, Link2, ListChecks } from 'lucide-react';
import { withAuth } from '@/hooks/withAuth';
import { useServerPage } from '@/hooks/use-server-page';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/stores/auth-store';
import { FilterBar, NoResults, ResultCount } from '@/components/shared/list-filters';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Pagination } from '@/components/shared/pagination';
import { LoadError } from '@/components/shared/load-error';
import { Skeleton } from '@/components/ui/skeleton';
import { LabelSkeleton } from '@/components/ui/loading-skeletons/building-blocks';
import { AuditTableSkeleton, ConsultationReviewPageSkeleton } from '@/components/ui/loading-skeletons';
import { FeedbackStatusBadge, PriorityBadge } from '@/components/consultation/consultation-badges';
import { ReviewPanel } from '@/components/consultation/review-panel';
import { RulesResults } from '@/components/consultation/rules-results';
import { BriefDialog } from '@/components/consultation/brief-dialog';
import {
  getFeedbackExport,
  getFeedbackItems,
  getFeedbackRules,
  getFeedbackSummary,
  getQuestionnaire,
  type FeedbackItem,
  type FeedbackSummary,
  type RuleQuestionResult,
} from '@/lib/consultation';
import { labelOf, type QuestionOption, type Questionnaire } from '@/lib/consultation-rules';
import { consultationSheets } from '@/lib/consultation-export';
import { exportSheetsToExcel } from '@/lib/export-utils';
import { BrandLogo } from '@/components/shared/brand-logo';
import { PAGE_STACK } from '@/lib/page-frames';
import { ROW_LINK, ROW_LINK_TEXT, ROW_TARGET, RowChevronCell, RowChevronHead } from '@/components/shared/row-link';
import { LoadingGate } from '@/components/ui/loading-gate';
import { useUrlParam } from '@/hooks/use-url-param';

/**
 * Review of the user consultation (Admin, or the ReviewFeedback permission): counters, the points filtered and
 * paged on the server, a panel to qualify each one, the « Règles à confirmer » answers, and the export. Submissions
 * are feedback: « Retenu comme exigence » qualifies a need, it changes nothing in the application.
 */

const FILTER_PARAMS = {
  service: 'service',
  theme: 'theme',
  stage: 'etape',
  priority: 'priorite',
  status: 'statut',
  search: 'q',
  from: 'du',
  to: 'au',
  sort: 'tri',
} as const;
const TEXT_FILTERS = ['search'] as const;
const TABS: readonly ('points' | 'regles')[] = ['points', 'regles'];

const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short' });

function ConsultationReviewPage() {
  const router = useRouter();
  const { toast } = useToast();
  const isAdmin = useAuthStore(s => s.user?.role === 'Admin');
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null);
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [rules, setRules] = useState<RuleQuestionResult[] | null>(null);
  const [rulesError, setRulesError] = useState(false);
  const [selected, setSelected] = useState<FeedbackItem | null>(null);
  const [exporting, setExporting] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [tab, setTab] = useUrlParam('onglet', 'points', { allowed: TABS });
  const [briefOpen, setBriefOpen] = useState(false);

  const {
    values: filters,
    applied,
    appliedKey,
    setFilter,
    reset,
    activeCount,
    isFiltered,
  } = useUrlFilters({
    params: FILTER_PARAMS,
    text: TEXT_FILTERS,
  });
  const from = filters.from === ANY ? '' : filters.from;
  const to = filters.to === ANY ? '' : filters.to;

  useEffect(() => {
    getQuestionnaire()
      .then(q => {
        if (!q.canReview) router.replace('/unauthorized');
        else setQuestionnaire(q);
      })
      .catch(() => setQuestionnaire(null));
  }, [router]);

  const loadSummary = useCallback(() => {
    getFeedbackSummary()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, []);
  useEffect(loadSummary, [loadSummary]);

  const query = useCallback(
    () => ({
      service: applied.service,
      theme: applied.theme,
      stage: applied.stage,
      priority: applied.priority,
      status: applied.status,
      search: applied.search,
      from: applied.from === ANY ? '' : applied.from,
      to: applied.to === ANY ? '' : applied.to,
      sort: applied.sort === ANY ? '' : applied.sort,
    }),
    [applied]
  );

  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(appliedKey, total);
  const fetchPage = useCallback(() => getFeedbackItems({ ...query(), page, pageSize }), [query, page, pageSize]);
  const { result, loading, error, reload } = useServerPage(fetchPage, settled);
  // the total of the last page loaded, which pulls an out-of-range page back (useUrlPaging)
  if (total !== (result?.total ?? null)) setTotal(result?.total ?? null);

  const fetchRules = useCallback(() => {
    getFeedbackRules()
      .then(setRules)
      .catch(() => setRulesError(true));
  }, []);
  const loadRules = useCallback(() => {
    setRulesError(false);
    fetchRules();
  }, [fetchRules]);
  // opening the tab asks again after a failure
  const [rulesTab, setRulesTab] = useState(tab);
  if (rulesTab !== tab) {
    setRulesTab(tab);
    if (tab === 'regles' && !rules) setRulesError(false);
  }
  useEffect(() => {
    if (tab === 'regles' && !rules) fetchRules();
  }, [tab, rules, fetchRules]);

  const exportPoints = async () => {
    if (!questionnaire) return;
    setExporting(true);
    try {
      const data = await getFeedbackExport(query());
      await exportSheetsToExcel(
        consultationSheets(data, questionnaire),
        `consultation-sigao-${new Date().toISOString().slice(0, 10)}`
      );
      toast({
        title: 'Export prêt',
        description: data.truncated
          ? `Les ${data.items.length} premiers points ont été exportés : affinez les filtres pour le reste.`
          : `${data.items.length} point${data.items.length > 1 ? 's' : ''} exporté${data.items.length > 1 ? 's' : ''}.`,
      });
    } catch {
      toast({ variant: 'destructive', title: 'L’export a échoué', description: 'Réessayez dans quelques instants.' });
    } finally {
      setExporting(false);
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/consultation`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Lien copié', description: url });
    } catch {
      toast({ title: 'Lien du questionnaire', description: url });
    }
  };

  const select = (name: keyof typeof FILTER_PARAMS, label: string, options: QuestionOption[], allLabel: string) => (
    <FormField label={label}>
      {control => (
        <Select value={filters[name]} onValueChange={v => setFilter(name, v)}>
          <SelectTrigger {...control}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{allLabel}</SelectItem>
            {options.map(o => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Contributions à la consultation"
        description="Examinez les propositions des services. Le statut « Retenu comme exigence » indique un besoin à traiter."
        breadcrumbs={[
          { label: 'Consultation SIGAO', href: '/consultation' },
          { label: 'Contributions', icon: ClipboardList },
        ]}
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => void copyLink()}>
              <Link2 aria-hidden="true" />
              Copier le lien du questionnaire
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void exportPoints()}
              loading={exporting}
              disabled={!questionnaire || exporting}
            >
              <Download aria-hidden="true" />
              Exporter
              <BrandLogo brand="excel" />
            </Button>
            <Button type="button" onClick={() => setBriefOpen(true)} disabled={!questionnaire}>
              {/* on white: its orange is unreadable on the blue button */}
              <BrandLogo brand="claude" decorative className="size-6 rounded-sm bg-background p-1" />
              Brief pour Claude Code
            </Button>
          </>
        }
      />

      {questionnaire && (
        <BriefDialog
          open={briefOpen}
          onClose={() => setBriefOpen(false)}
          questionnaire={questionnaire}
          filters={query()}
          filtered={isFiltered}
        />
      )}

      <Counters summary={summary} questionnaire={questionnaire} />

      <Tabs value={tab} onValueChange={value => setTab(value as (typeof TABS)[number])}>
        <TabsList className="max-sm:w-full max-sm:[&>*]:w-full">
          <TabsTrigger value="points">
            <Flag className="size-4" aria-hidden="true" />
            Points signalés
          </TabsTrigger>
          <TabsTrigger value="regles">
            <ListChecks className="size-4" aria-hidden="true" />
            Règles à confirmer
          </TabsTrigger>
        </TabsList>

        <TabsContent value="points" className={PAGE_STACK}>
          <Card>
            <CardContent>
              <FilterBar
                label="Filtrer les points"
                activeCount={activeCount}
                onReset={reset}
                collapseOnPhone
                count={result && result.items.length > 0 && <ResultCount total={result.total} loading={loading} />}
              >
                <FormField label="Recherche">
                  <Input
                    type="search"
                    placeholder="Titre, contenu, auteur, référence…"
                    value={filters.search}
                    onChange={e => setFilter('search', e.target.value)}
                  />
                </FormField>
                {questionnaire ? (
                  <>
                    {select('service', 'Service', questionnaire.services, 'Tous')}
                    {select('theme', 'Thème', questionnaire.themes, 'Tous')}
                    {select('stage', 'Étape', questionnaire.stages, 'Toutes')}
                    {select('priority', 'Priorité', questionnaire.priorities, 'Toutes')}
                    {select('status', 'Statut', questionnaire.statuses, 'Tous')}
                  </>
                ) : (
                  // their places, so the dates and the list under them don't move when the options arrive
                  Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="space-y-2" aria-hidden="true">
                      <LabelSkeleton className="w-16" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                  ))
                )}
                <FormField label="Du">
                  <Input
                    type="date"
                    value={from}
                    max={to || undefined}
                    onChange={e => setFilter('from', e.target.value)}
                  />
                </FormField>
                <FormField label="Au">
                  <Input
                    type="date"
                    value={to}
                    min={from || undefined}
                    onChange={e => setFilter('to', e.target.value)}
                  />
                </FormField>
                {select(
                  'sort',
                  'Tri',
                  [
                    { value: 'priority', label: 'Priorité, la plus haute d’abord' },
                    { value: 'oldest', label: 'Les plus anciens d’abord' },
                  ],
                  'Les plus récents d’abord'
                )}
              </FilterBar>
              {error ? (
                <LoadError title="Les contributions n’ont pas pu être chargées" onRetry={reload} />
              ) : !result || !questionnaire ? (
                <AuditTableSkeleton />
              ) : result.items.length === 0 ? (
                <NoResults
                  filtered={isFiltered}
                  onReset={reset}
                  icon={Inbox}
                  emptyTitle="Aucune contribution pour l’instant"
                  emptyDescription="Partagez le lien du questionnaire (bouton « Copier le lien ») : les points envoyés apparaîtront ici."
                  noMatchDescription="Aucun point ne correspond à ces critères. Modifiez-les ou réinitialisez-les."
                />
              ) : (
                <>
                  <Table aria-busy={loading} containerClassName="rounded-md border" scrollLabel="Points signalés">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Référence</TableHead>
                        <TableHead>Point</TableHead>
                        <TableHead>Service</TableHead>
                        <TableHead>Étape</TableHead>
                        <TableHead>Priorité</TableHead>
                        <TableHead>Statut</TableHead>
                        <RowChevronHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.items.map(item => (
                        <TableRow key={item.id} className={ROW_TARGET}>
                          <TableCell className="whitespace-nowrap align-top">
                            <div className="font-mono text-xs">{item.reference}</div>
                            <div className="text-xs text-muted-foreground">
                              {day.format(new Date(item.submittedAt))}
                            </div>
                          </TableCell>
                          <TableCell className="min-w-64 align-top">
                            <button type="button" onClick={() => setSelected(item)} data-row-link className={ROW_LINK}>
                              <span className={ROW_LINK_TEXT}>{item.title}</span>
                            </button>
                            <div className="text-xs text-muted-foreground">
                              {labelOf(questionnaire.themes, item.reviewTheme ?? item.theme)} · {item.authorName}
                              {item.attachments.length > 0 &&
                                ` · ${item.attachments.length} pièce${item.attachments.length > 1 ? 's' : ''} jointe${item.attachments.length > 1 ? 's' : ''}`}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap align-top">
                            {item.service === 'AUTRE' ? (item.serviceOther ?? 'Autre') : item.service}
                          </TableCell>
                          <TableCell className="align-top">
                            {labelOf(questionnaire.stages, item.reviewStage ?? item.stage)}
                          </TableCell>
                          <TableCell className="align-top">
                            <PriorityBadge
                              priority={item.reviewPriority ?? item.priority}
                              reviewed={!!item.reviewPriority}
                            />
                          </TableCell>
                          <TableCell className="align-top">
                            <FeedbackStatusBadge status={item.status} />
                            {item.requirementRef && <div className="mt-1 font-mono text-xs">{item.requirementRef}</div>}
                          </TableCell>
                          <RowChevronCell className="align-top" />
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <Pagination
                    page={page}
                    pageSize={pageSize}
                    total={result.total}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    loading={loading}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="regles">
          {rulesError ? (
            <LoadError title="Les réponses n’ont pas pu être chargées" onRetry={loadRules} />
          ) : !rules || !questionnaire ? (
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-72 rounded-full" />
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>
          ) : (
            <RulesResults rules={rules} questionnaire={questionnaire} />
          )}
        </TabsContent>
      </Tabs>

      {selected && questionnaire && (
        <ReviewPanel
          item={selected}
          questionnaire={questionnaire}
          canDelete={isAdmin}
          onClose={() => setSelected(null)}
          onSaved={() => {
            reload();
            loadSummary();
            setRules(null);
          }}
          onDeleted={() => {
            setSelected(null);
            reload();
            loadSummary();
            setRules(null);
          }}
        />
      )}
    </div>
  );
}

function Counters({
  summary,
  questionnaire,
}: {
  summary: FeedbackSummary | null;
  questionnaire: Questionnaire | null;
}) {
  if (!summary || !questionnaire) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-36 rounded-lg lg:h-18" />
        <Skeleton className="h-5 w-96 max-w-full rounded-full" />
      </div>
    );
  }
  const open = (summary.byStatus.NOUVEAU ?? 0) + (summary.byStatus.EN_ANALYSE ?? 0);
  const tiles = [
    {
      label: 'Contributions',
      value: summary.submissions,
      detail: `${summary.participants} participant${summary.participants > 1 ? 's' : ''}`,
    },
    { label: 'Points signalés', value: summary.items, detail: `${open} à examiner` },
    { label: 'Bloquants ouverts', value: summary.blocking, detail: 'priorité « Bloquant », pas encore traités' },
    {
      label: 'Retenus comme exigence',
      value: summary.byStatus.RETENU ?? 0,
      detail: `${summary.byStatus.TRAITE ?? 0} traité${(summary.byStatus.TRAITE ?? 0) > 1 ? 's' : ''}`,
    },
  ];
  const services = Object.entries(summary.byService).sort((a, b) => b[1] - a[1]);
  return (
    <section aria-label="Synthèse" className="space-y-2">
      {/* One strip of figures, not four cards: a summary above the list, which is what the page is for */}
      <Card className="grid grid-cols-2 lg:grid-cols-4">
        {tiles.map(t => (
          <dl key={t.label} className="flex min-w-0 flex-wrap content-start items-baseline gap-x-2 px-4 py-2 sm:px-6">
            <dt className="w-full text-sm text-muted-foreground">{t.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{t.value}</dd>
            <dd className="min-w-0 flex-1 text-xs text-muted-foreground">{t.detail}</dd>
          </dl>
        ))}
      </Card>
      {services.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Points par service :{' '}
          {services.map(([s, n], i) => (
            <span key={s}>
              {i > 0 && ' · '}
              <span className="font-medium text-foreground">
                {labelOf(questionnaire.services, s).replace(/ \(.*\)$/, '')}
              </span>{' '}
              {n}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

const AuthedPage = withAuth(ConsultationReviewPage);

// useSearchParams (filters and page in the URL) needs a Suspense boundary
export default function ConsultationReviewRoute() {
  return (
    <Suspense fallback={<ConsultationReviewPageSkeleton />}>
      <LoadingGate skeleton={<ConsultationReviewPageSkeleton />}>
        <AuthedPage />
      </LoadingGate>
    </Suspense>
  );
}
