import type { ExportRow } from '@/lib/export-utils';
import type { FeedbackExport } from '@/lib/consultation';
import { PRIORITY_LABELS, STATUS_LABELS, answerText, labelOf, type Questionnaire } from '@/lib/consultation-rules';

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '');

/**
 * The consultation export: « Points » (one row per point, with the participant's profile and the review) and
 * « Réponses » (one row per contribution, one column per question, labels rather than codes).
 */
export function consultationSheets(data: FeedbackExport, q: Questionnaire): { name: string; rows: ExportRow[] }[] {
  const points: ExportRow[] = data.items.map(i => ({
    Référence: i.reference,
    'Envoyé le': day(i.submittedAt),
    Auteur: i.authorName,
    Service: labelOf(q.services, i.service) + (i.serviceOther ? ` (${i.serviceOther})` : ''),
    Fonction: i.function,
    Direction: i.directionName ?? '',
    'Contact accepté': i.mayContact ? (i.authorEmail ?? 'Oui') : 'Non',
    'Étape du questionnaire': labelOf(
      q.steps.map(s => ({ value: s.key, label: s.title })),
      i.step
    ),
    Thème: labelOf(q.themes, i.theme),
    'Étape concernée': labelOf(q.stages, i.stage),
    Titre: i.title,
    'Situation actuelle': i.currentSituation,
    'Comportement attendu': i.expectedBehaviour,
    'Impact opérationnel': labelOf(q.impacts, i.impact),
    'Précisions sur l’impact': i.impactDetail ?? '',
    Exemple: i.example ?? '',
    'Priorité (participant)': PRIORITY_LABELS[i.priority] ?? i.priority,
    'Pièces jointes': i.attachments.map(a => a.fileName).join(', '),
    Statut: STATUS_LABELS[i.status] ?? i.status,
    'Priorité (examen)': i.reviewPriority ? (PRIORITY_LABELS[i.reviewPriority] ?? i.reviewPriority) : '',
    'Thème (examen)': i.reviewTheme ? labelOf(q.themes, i.reviewTheme) : '',
    'Étape (examen)': i.reviewStage ? labelOf(q.stages, i.reviewStage) : '',
    'Doublon de': i.duplicateOfReference ?? '',
    'N° d’exigence': i.requirementRef ?? '',
    'Note interne': i.reviewNote ?? '',
    'Réponse au participant': i.publicNote ?? '',
    'Examiné par': i.reviewedByName ?? '',
    'Examiné le': day(i.reviewedAt),
  }));

  // one column per question; a label used by several questions (« Précisez ») gets its step's title
  const counts = new Map<string, number>();
  q.questions.forEach(question => counts.set(question.label, (counts.get(question.label) ?? 0) + 1));
  const header = (key: string, label: string, step: string) =>
    (counts.get(label) ?? 0) > 1
      ? `${label} (${q.steps.find(s => s.key === step)?.title ?? step}, ${key.split('.').pop()})`
      : label;

  const answers: ExportRow[] = data.submissions.map(s => {
    const row: ExportRow = {
      Contribution: s.reference,
      'Envoyée le': day(s.submittedAt),
      Auteur: s.authorName,
      Direction: s.directionName ?? '',
    };
    for (const question of q.questions)
      row[header(question.key, question.label, question.step)] = s.answers[question.key]
        ? answerText(question, s.answers[question.key])
        : '';
    return row;
  });

  return [
    { name: 'Points', rows: points },
    { name: 'Réponses', rows: answers },
  ];
}
