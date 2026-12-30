'use client';

import { Paperclip } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { FeedbackStatusBadge } from './consultation-badges';
import { attachmentUrl, type MySubmission } from '@/lib/consultation';
import { labelOf, type QuestionOption } from '@/lib/consultation-rules';

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

/** The participant's own contributions and what became of each point (status and the note meant for them). */
export function MyContributions({ submissions, themes }: { submissions: MySubmission[]; themes: QuestionOption[] }) {
  const { visible, remaining, more } = useShowMore(submissions, 3);
  if (submissions.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <h2 className="min-w-0 break-words text-lg font-semibold">Mes contributions</h2>
        <CardDescription>La suite donnée à chacun de vos points, mise à jour au fil de l’examen.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {visible.map(s => (
          <section key={s.id} aria-labelledby={`mine-${s.id}`} className="space-y-3">
            <h3 id={`mine-${s.id}`} className="flex flex-wrap items-baseline gap-x-3 text-sm">
              <span className="font-mono font-semibold">{s.reference}</span>
              <span className="text-muted-foreground">envoyée le {dateTime.format(new Date(s.submittedAt))}</span>
            </h3>
            {s.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">Réponses au questionnaire, sans point signalé.</p>
            ) : (
              <ul className="space-y-2">
                {s.items.map(item => (
                  <li key={item.id} className="space-y-2 rounded-md border p-3 text-sm">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <p className="min-w-0 break-words font-medium">
                        <span className="mr-2 font-mono text-xs text-muted-foreground">{item.reference}</span>
                        {item.title}
                      </p>
                      <FeedbackStatusBadge status={item.status} />
                    </div>
                    <p className="text-muted-foreground">{labelOf(themes, item.theme)}</p>
                    {item.publicNote && (
                      <p className="whitespace-pre-line break-words rounded-md bg-muted p-2">
                        <span className="font-medium">Réponse de l’équipe projet : </span>
                        {item.publicNote}
                      </p>
                    )}
                    {item.attachments.length > 0 && (
                      <ul className="flex flex-wrap gap-x-4 gap-y-1">
                        {item.attachments.map(a => (
                          <li key={a.id}>
                            <a
                              href={attachmentUrl(a.id)}
                              className="inline-flex items-center gap-1 text-primary-text underline underline-offset-2"
                            >
                              <Paperclip className="size-3" aria-hidden="true" />
                              {a.fileName}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <ShowMoreButton remaining={remaining} onClick={more} feminine label="contributions" className="pt-0" />
      </CardContent>
    </Card>
  );
}
