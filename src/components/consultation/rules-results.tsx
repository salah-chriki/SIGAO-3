'use client';

import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import type { RuleQuestionResult } from '@/lib/consultation';
import { labelOf, type Questionnaire } from '@/lib/consultation-rules';

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** What participants added in their own words, the first ones until « Afficher plus » */
function RuleTexts({
  texts,
  label,
  serviceLabel,
}: {
  texts: RuleQuestionResult['texts'];
  label: string;
  serviceLabel: (service: string) => string;
}) {
  const { visible, remaining, more } = useShowMore(texts, 5);
  return (
    <>
      <ul className="space-y-1 text-sm">
        {visible.map((t, i) => (
          <li key={i} className="break-words">
            <span className="font-mono text-xs text-muted-foreground">{t.submissionReference}</span> ·{' '}
            {serviceLabel(t.service)} · <span className="text-muted-foreground">{t.label} :</span> {t.value}
          </li>
        ))}
      </ul>
      <ShowMoreButton remaining={remaining} onClick={more} feminine label={`précisions, ${label}`} />
    </>
  );
}

/**
 * « Règles à confirmer »: how each service answered the questions that set a business rule (thresholds, visa
 * amount, legal period, contracting steps, stage name…). Information to decide with, never applied by itself;
 * figures that come from a legal text must be checked against that text.
 */
export function RulesResults({ rules, questionnaire }: { rules: RuleQuestionResult[]; questionnaire: Questionnaire }) {
  const serviceLabel = (s: string) => labelOf(questionnaire.services, s).replace(/ \(.*\)$/, '');
  return (
    <div className="space-y-6">
      <Alert variant="warning">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>À vérifier avant toute décision</AlertTitle>
        <AlertDescription>
          Ces réponses éclairent des règles encore ouvertes ; elles ne modifient rien dans SIGAO. Les montants et délais
          qui découlent d’un texte réglementaire (seuil de visa, délai avant l’ouverture des plis) doivent être
          confirmés par le texte cité.
        </AlertDescription>
      </Alert>
      {rules.map(rule => {
        const question = questionnaire.questions.find(q => q.key === rule.key);
        const services = [
          ...new Set([...Object.values(rule.counts).flatMap(c => Object.keys(c)), ...Object.keys(rule.numbers)]),
        ].sort();
        return (
          <Card key={rule.key}>
            <CardHeader>
              <h3 className="min-w-0 break-words text-base font-semibold">{rule.label}</h3>
              <CardDescription>
                {rule.respondents === 0
                  ? 'Aucune réponse pour l’instant.'
                  : `${rule.respondents} réponse${rule.respondents > 1 ? 's' : ''}.`}
              </CardDescription>
            </CardHeader>
            {rule.respondents > 0 && (
              <CardContent className="space-y-4">
                {rule.type === 'number' ? (
                  <Table containerClassName="rounded-md border" scrollLabel={rule.label}>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Service</TableHead>
                        <TableHead className="text-right">Réponses</TableHead>
                        <TableHead className="text-right">Médiane (jours ouvrés)</TableHead>
                        <TableHead className="text-right">Min.</TableHead>
                        <TableHead className="text-right">Max.</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Object.entries(rule.numbers).map(([service, values]) => (
                        <TableRow key={service}>
                          <TableCell>{serviceLabel(service)}</TableCell>
                          <TableCell className="text-right">{values.length}</TableCell>
                          <TableCell className="text-right">{median(values).toLocaleString('fr-FR')}</TableCell>
                          <TableCell className="text-right">{Math.min(...values)}</TableCell>
                          <TableCell className="text-right">{Math.max(...values)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <Table containerClassName="rounded-md border" scrollLabel={rule.label}>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Réponse</TableHead>
                        {services.map(s => (
                          <TableHead key={s} className="text-right">
                            {serviceLabel(s)}
                          </TableHead>
                        ))}
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(question?.options ?? [])
                        .filter(o => rule.counts[o.value])
                        .map(o => (
                          <TableRow key={o.value}>
                            <TableCell>{o.label}</TableCell>
                            {services.map(s => (
                              <TableCell key={s} className="text-right">
                                {rule.counts[o.value]?.[s] ?? 0}
                              </TableCell>
                            ))}
                            <TableCell className="text-right font-medium">
                              {Object.values(rule.counts[o.value]).reduce((a, b) => a + b, 0)}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                )}
                {rule.texts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Précisions données</p>
                    <RuleTexts texts={rule.texts} label={rule.label} serviceLabel={serviceLabel} />
                  </div>
                )}
              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}
