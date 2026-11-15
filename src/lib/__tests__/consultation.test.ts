import { describe, expect, it, vi } from 'vitest';
import {
  answerText,
  fileRefusal,
  isVisible,
  keptAnswers,
  questionsByKey,
  stepErrors,
  visibleQuestions,
  type Answers,
  type DraftItem,
  type Question,
  type Questionnaire,
} from '../consultation-rules';
import { consultationSheets } from '../consultation-export';
import { getPermissionGrantsForRole, MANAGEABLE_PERMISSIONS, buildPermissionPayload } from '../user-permissions';

vi.mock('@/lib/api', () => ({ fetchFromApi: vi.fn(), mutateApi: vi.fn() }));
const { fieldIdOfServerError } = await import('../consultation');

const q = (over: Partial<Question> & Pick<Question, 'key' | 'step' | 'type'>): Question => ({
  label: over.key,
  required: false,
  ruleToConfirm: false,
  ...over,
});

const yesNo = [
  { value: 'OUI', label: 'Oui' },
  { value: 'NON', label: 'Non' },
];

/** A small questionnaire with the same kinds of rules as the real one (SIGAO-API Consultation/Questionnaire.cs). */
const questionnaire: Questionnaire = {
  version: 1,
  open: true,
  defaultService: 'SM',
  userName: 'Test',
  canReview: false,
  steps: [
    { key: 'profil', title: 'Votre profil', intro: '' },
    {
      key: 'informations',
      title: 'Informations',
      intro: '',
      defaultTheme: 'INFORMATION',
      requireItemWhen: [{ key: 'informations.missingDocs', anyOf: ['OUI'] }],
    },
    { key: 'delais', title: 'Délais', intro: '', defaultTheme: 'DELAIS' },
  ],
  questions: [
    q({ key: 'profil.service', step: 'profil', type: 'single', required: true, label: 'Votre service', options: [{ value: 'SM', label: 'SM' }, { value: 'SB', label: 'SB' }] }),
    q({ key: 'profil.usage', step: 'profil', type: 'single', required: true, label: 'Usage', options: [{ value: 'JAMAIS', label: 'Pas encore' }, { value: 'REGULIER', label: 'Régulièrement' }] }),
    q({ key: 'informations.missingDocs', step: 'informations', type: 'single', required: true, label: 'Documents manquants', options: yesNo }),
    q({ key: 'informations.visa', step: 'informations', type: 'single', required: true, label: 'Seuil de visa', services: ['SM'], options: [{ value: 'AUTRE', label: 'Autre' }, { value: 'NSP', label: 'Je ne sais pas' }] }),
    q({ key: 'informations.visaOther', step: 'informations', type: 'text', required: true, maxLength: 10, label: 'Montant', showIf: [{ key: 'informations.visa', anyOf: ['AUTRE'] }] }),
    q({ key: 'delais.normal', step: 'delais', type: 'number', min: 1, max: 120, label: 'Normal' }),
    q({ key: 'delais.late', step: 'delais', type: 'number', min: 1, max: 240, label: 'Retard', mustExceed: 'delais.normal' }),
    q({ key: 'delais.who', step: 'delais', type: 'multi', label: 'Qui alerter', exclusiveOption: 'NSP', options: [{ value: 'A', label: 'A' }, { value: 'NSP', label: 'Je ne sais pas' }] }),
    q({ key: 'delais.ease', step: 'delais', type: 'single', label: 'Facilité', showIf: [{ key: 'profil.usage', anyOf: ['REGULIER'] }], options: yesNo }),
  ],
  serviceStages: {},
  themes: [{ value: 'INFORMATION', label: 'Information manquante' }],
  stages: [{ value: 'TENDERING', label: 'Appel d’offres' }],
  impacts: [{ value: 'RALENTIT', label: 'Ralentit le traitement' }],
  priorities: [{ value: 'IMPORTANT', label: 'Important' }],
  statuses: [{ value: 'NOUVEAU', label: 'Nouveau' }],
  services: [{ value: 'SM', label: 'Service des marchés (SM)' }, { value: 'SB', label: 'Service budget (SB)' }],
  limits: {
    maxItems: 30,
    maxAttachmentsPerItem: 3,
    maxAttachmentBytes: 5 * 1024 * 1024,
    maxRequestAttachmentBytes: 15 * 1024 * 1024,
    attachmentExtensions: ['.png', '.jpg', '.jpeg', '.pdf'],
    titleLength: 150,
    situationLength: 2000,
    expectedLength: 2000,
    impactDetailLength: 1000,
    exampleLength: 1000,
  },
};
const step = (key: string) => questionnaire.steps.find(s => s.key === key)!;
const point = (stepKey: string): DraftItem => ({
  localId: 'p1',
  step: stepKey,
  theme: 'INFORMATION',
  title: 'Titre',
  currentSituation: 'Aujourd’hui',
  expectedBehaviour: 'Demain',
  stage: 'TENDERING',
  impact: 'RALENTIT',
  impactDetail: '',
  example: '',
  priority: 'IMPORTANT',
  files: [],
});

describe('consultation questionnaire rules (same as the API validator)', () => {
  it('shows a question to its services only, and a conditional one when its answer is given', () => {
    const all = questionsByKey(questionnaire);
    const visa = all.get('informations.visa')!;
    const other = all.get('informations.visaOther')!;
    expect(isVisible(visa, { 'profil.service': ['SM'] }, all)).toBe(true);
    expect(isVisible(visa, { 'profil.service': ['SB'] }, all)).toBe(false);
    expect(isVisible(other, { 'profil.service': ['SM'], 'informations.visa': ['AUTRE'] }, all)).toBe(true);
    // the condition's own question is hidden for an SB: so is the follow-up, whatever was answered
    expect(isVisible(other, { 'profil.service': ['SB'], 'informations.visa': ['AUTRE'] }, all)).toBe(false);
  });

  it('asks only people who used SIGAO to rate it', () => {
    const answers: Answers = { 'profil.service': ['SM'], 'profil.usage': ['JAMAIS'] };
    expect(visibleQuestions(questionnaire, 'delais', answers).map(x => x.key)).not.toContain('delais.ease');
    answers['profil.usage'] = ['REGULIER'];
    expect(visibleQuestions(questionnaire, 'delais', answers).map(x => x.key)).toContain('delais.ease');
  });

  it('stops a step on missing required answers, keyed by field id', () => {
    const errors = stepErrors(questionnaire, step('informations'), { 'profil.service': ['SM'] }, []);
    expect(Object.keys(errors)).toEqual(['q-informations-missingDocs', 'q-informations-visa']);
    expect(errors['q-informations-visa']).toBe('Seuil de visa : choisissez une réponse.');
  });

  it('wants a point when a gap is reported, in that step', () => {
    const answers: Answers = { 'profil.service': ['SB'], 'informations.missingDocs': ['OUI'] };
    expect(stepErrors(questionnaire, step('informations'), answers, [point('delais')])).toHaveProperty('points-informations');
    expect(stepErrors(questionnaire, step('informations'), answers, [point('informations')])).toEqual({});
  });

  it('checks whole numbers, the late threshold after the normal one, and « Je ne sais pas » alone', () => {
    const base: Answers = { 'profil.service': ['SM'] };
    expect(stepErrors(questionnaire, step('delais'), { ...base, 'delais.normal': ['0'] }, [])).toHaveProperty('q-delais-normal');
    expect(stepErrors(questionnaire, step('delais'), { ...base, 'delais.normal': ['10'], 'delais.late': ['10'] }, [])['q-delais-late']).toMatch(
      /après le délai normal \(10 jours\)/
    );
    expect(stepErrors(questionnaire, step('delais'), { ...base, 'delais.normal': ['10'], 'delais.late': ['15'] }, [])).toEqual({});
    expect(stepErrors(questionnaire, step('delais'), { ...base, 'delais.who': ['A', 'NSP'] }, [])).toHaveProperty('q-delais-who');
  });

  it('sends only the answers of questions still shown', () => {
    const kept = keptAnswers(questionnaire, {
      'profil.service': ['SB'],
      'informations.visa': ['AUTRE'], // SM only
      'informations.visaOther': ['3 000 000'],
      'delais.who': ['A', ' '],
    });
    expect(kept).toEqual({ 'profil.service': ['SB'], 'delais.who': ['A'] });
  });

  it('refuses files that are not PNG, JPG or PDF, empty or too large', () => {
    const file = (name: string, size: number) => new File([new Uint8Array(size)], name);
    expect(fileRefusal(file('capture.PNG', 10), questionnaire.limits)).toBeNull();
    expect(fileRefusal(file('note.docx', 10), questionnaire.limits)).toMatch(/PNG, JPG et PDF/);
    expect(fileRefusal(file('vide.pdf', 0), questionnaire.limits)).toMatch(/vide/);
    expect(fileRefusal(file('grand.jpg', 6 * 1024 * 1024), questionnaire.limits)).toMatch(/dépasse 5 Mo/);
  });

  it('writes answers with their labels', () => {
    const all = questionsByKey(questionnaire);
    expect(answerText(all.get('delais.who')!, ['A', 'NSP'])).toBe('A, Je ne sais pas');
    expect(answerText(all.get('delais.normal')!, ['7'])).toBe('7 jours ouvrés');
    expect(answerText(all.get('delais.normal')!, undefined)).toBe('—');
  });

  it('points the API’s field errors at the right place on the page', () => {
    expect(fieldIdOfServerError('answers.profil.function')).toBe('q-profil-function');
    expect(fieldIdOfServerError('items[2].attachments')).toBe('point-2');
    expect(fieldIdOfServerError('steps.informations')).toBe('points-informations');
    expect(fieldIdOfServerError('submissionKey')).toBe('consultation-submit');
  });
});

describe('consultation export', () => {
  it('has a points sheet with labels and a answers sheet with unique columns', () => {
    const shared = { ...questionnaire, questions: [...questionnaire.questions, q({ key: 'delais.normalOther', step: 'delais', type: 'text', label: 'Montant' })] };
    const sheets = consultationSheets(
      {
        truncated: false,
        items: [
          {
            ...point('informations'),
            id: 'i1',
            reference: 'CONS-2026-0001-1',
            submissionId: 's1',
            submissionReference: 'CONS-2026-0001',
            submittedAt: '2026-11-15T10:00:00Z',
            authorName: 'A. Test',
            service: 'SM',
            function: 'Chef',
            mayContact: false,
            status: 'RETENU',
            reviewPriority: 'BLOQUANT',
            requirementRef: 'EX-001',
            rowVersion: 'x',
            attachments: [{ id: 'a', fileName: 'pv.png', contentType: 'image/png', size: 10 }],
          },
        ],
        submissions: [
          {
            id: 's1',
            reference: 'CONS-2026-0001',
            submittedAt: '2026-11-15T10:00:00Z',
            authorName: 'A. Test',
            service: 'SM',
            function: 'Chef',
            mayContact: false,
            questionnaireVersion: 1,
            answers: { 'profil.service': ['SM'], 'informations.visaOther': ['2 000 000'] },
            items: [],
          },
        ],
      },
      shared
    );
    expect(sheets.map(s => s.name)).toEqual(['Points', 'Réponses']);
    const row = sheets[0].rows[0];
    expect(row['Statut']).toBe('Retenu comme exigence');
    expect(row['Priorité (examen)']).toBe('Bloquant');
    expect(row['Pièces jointes']).toBe('pv.png');
    const columns = Object.keys(sheets[1].rows[0]);
    expect(new Set(columns).size).toBe(columns.length);
    expect(columns.filter(c => c.startsWith('Montant'))).toHaveLength(2);
    expect(sheets[1].rows[0]['Votre service']).toBe('SM');
  });
});

describe('ReviewFeedback permission (mirrors SIGAO-API Models/Permissions.cs)', () => {
  it('is on by default for the functional administrator and listed, so saving an account keeps it', () => {
    expect(MANAGEABLE_PERMISSIONS).toContain('ReviewFeedback');
    expect(getPermissionGrantsForRole('FunctionalAdmin').ReviewFeedback).toBe(true);
    expect(getPermissionGrantsForRole('SM').ReviewFeedback).toBe(false);
    expect(buildPermissionPayload('FunctionalAdmin', getPermissionGrantsForRole('FunctionalAdmin')).permissions).toContain('ReviewFeedback');
    expect(getPermissionGrantsForRole('SM', { permissions: ['ReviewFeedback'] }).ReviewFeedback).toBe(true);
  });
});
