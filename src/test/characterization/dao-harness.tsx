/**
 * Shared setup for the DAO detail characterization tests (cleanup hotspots #1, #2, #3): a frozen clock and
 * timezone, a project fixture at any workflow stage, store resets, a text outline of what the user sees, and a
 * diff of what an action sends to the API. Each test file still declares its own `vi.mock`s (they are hoisted
 * per file) using fake-backend.ts and stubs.tsx.
 */
import { vi } from 'vitest';
import { within } from '@testing-library/react';
import type { Project, ProjectStage, User, UserRole } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDocumentStore } from '@/stores/document-store';
import { backend } from './fake-backend';
import { stubArgs as stubArgsRef } from './stubs';
import { clearToasts } from './toast-log';

// Users are in Morocco; pin the zone so date rendering is the same on every machine (UTC+1 outside Ramadan).
process.env.TZ = 'Africa/Casablanca';

// jsdom lacks what Radix Select and popovers call on pointer events and when opening
const DOM_POLYFILLS: Record<string, () => unknown> = {
  hasPointerCapture: () => false,
  setPointerCapture: () => undefined,
  releasePointerCapture: () => undefined,
  scrollIntoView: () => undefined,
};
for (const [name, impl] of Object.entries(DOM_POLYFILLS)) {
  if (!(name in Element.prototype)) Object.defineProperty(Element.prototype, name, { value: impl, configurable: true });
}

export const NOW = new Date('2026-04-15T10:00:00.000Z');

export function freezeClock() {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
}

export function user(role: UserRole, overrides: Partial<User> = {}): User {
  return {
    id: `${role.toLowerCase()}1`,
    fullName: `${role} One`,
    email: `${role.toLowerCase()}@sigao.test`,
    password: '',
    role,
    directionId: 'dir-a',
    divisionId: 'div-a',
    permissions: ['AccessAOHistory'],
    isActive: true,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    ...overrides,
  } as User;
}

const ORDER: ProjectStage[] = [
  'ELABORATION',
  'EXAMEN_SM',
  'VALIDATION_CE',
  'VALIDATION_ESTIMATION_SB',
  'READY_FOR_PUBLICATION',
  'TENDERING',
  'AWARDING',
  'CONTRACTING',
  'EXECUTION',
  'RECEPTION',
  'LIQUIDATION',
  'CLOSED',
];

const reached = (stage: ProjectStage, from: ProjectStage) => ORDER.indexOf(stage) >= ORDER.indexOf(from);

/**
 * A project as it looks at `stage`, with the data the earlier stages would have filled in: two lots, bids from
 * TENDERING, awards and one market per lot from CONTRACTING, a started execution from EXECUTION.
 */
export function projectAt(stage: ProjectStage, overrides: Partial<Project> = {}): Project {
  const bids = (lot: string, base: number) =>
    reached(stage, 'TENDERING')
      ? [
          {
            id: `bid-${lot}-a`,
            companyName: `Alpha ${lot}`,
            taxId: `ICE-${lot}-A`,
            amount: base,
            executionTimeframe: '90 jours',
            observations: '',
            submissionDate: '2026-03-01',
          },
          {
            id: `bid-${lot}-b`,
            companyName: `Beta ${lot}`,
            taxId: `ICE-${lot}-B`,
            amount: base + 5000,
            executionTimeframe: '120 jours',
            observations: 'Variante',
            submissionDate: '2026-03-02',
          },
        ]
      : [];
  const awarded = reached(stage, 'CONTRACTING');
  const lots = [
    {
      id: 'lot-1',
      lotNumber: '1',
      title: 'Chambres froides A',
      description: 'Bloc A',
      estimatedBudget: 200000,
      bids: bids('1', 180000),
      awardedBidId: awarded ? 'bid-1-a' : undefined,
    },
    {
      id: 'lot-2',
      lotNumber: '2',
      title: 'Chambres froides B',
      description: 'Bloc B',
      estimatedBudget: 100000,
      bids: bids('2', 90000),
      awardedBidId: awarded ? 'bid-2-b' : undefined,
    },
  ];
  const executing = reached(stage, 'EXECUTION');
  const contract = {
    content: '',
    signedByHolder: executing,
    signedByST: executing,
    budgetApproved: executing,
    marketApproved: executing,
    marketVisa: executing,
    approvalNotified: executing,
    prestataireSigned: executing,
    finalGuaranteeUrl: executing ? '#' : undefined,
    osNotificationDate: executing ? '2026-04-01' : undefined,
    osEffectiveDate: executing ? '2026-04-02' : undefined,
  };
  const markets = awarded
    ? lots.map((lot, i) => ({
        id: `m-${i + 1}`,
        reference: `M-00${i + 1}/2026`,
        stage: executing ? 'EXECUTION' : 'CONTRACTING',
        lots: [lot],
        contract: { ...contract },
        execution: executing ? { status: 'En cours' } : undefined,
      }))
    : [];
  return {
    id: 'p1',
    name: 'Nettoyage des chambres froides',
    initiatorId: 'st1',
    initiatorName: 'ST One',
    directionId: 'dir-a',
    divisionId: 'div-a',
    projectMasterId: 'pm1',
    stage,
    dao: {
      title: 'DAO nettoyage',
      description: 'Nettoyage et désinfection',
      estimatedBudget: 300000,
      stage,
      priority: 'Moyenne',
      nature: 'Travaux',
      passationMode: 'Appel d’offres ouvert',
      reference: '12/2026',
      expectedLaunchDate: '2026-04-01',
      lots,
      documents: [
        { id: 'doc-1', name: 'CPS.pdf', url: '#', category: 'CPS', uploadedBy: 'st1' },
        { id: 'doc-2', name: 'RC.pdf', url: '#', category: 'RC', uploadedBy: 'st1' },
      ],
      revisions: [],
      isPublished: reached(stage, 'TENDERING'),
      daoSigned: reached(stage, 'READY_FOR_PUBLICATION') && reached(stage, 'TENDERING'),
      commissionTransmission: reached(stage, 'TENDERING'),
    },
    markets,
    execution: executing ? { status: 'En cours' } : undefined,
    history: [
      {
        id: 'h1',
        timestamp: '2026-02-01T08:00:00Z',
        actionDate: '2026-02-01',
        userId: 'st1',
        action: 'DAO_CREATED',
        stage: 'ELABORATION',
      },
      {
        id: 'h2',
        timestamp: '2026-02-03T08:00:00Z',
        actionDate: '2026-02-03',
        userId: 'st1',
        action: 'DAO_SUBMITTED_SM',
        stage: 'EXAMEN_SM',
      },
    ],
    createdAt: '2026-02-01T08:00:00Z',
    updatedAt: '2026-02-03T08:00:00Z',
    ...overrides,
  } as unknown as Project;
}

export function resetStores(current: User, projects: Project[] = []) {
  backend.reset();
  clearToasts();
  backend.responses.projects = projects;
  for (const k of Object.keys(stubArgsRef)) delete stubArgsRef[k];
  localStorage.clear();
  useAuthStore.setState({ user: current, allUsers: [current, user('ST', { id: 'st1' })] } as never);
  useProjectStore.setState({
    projects,
    detail: null,
    _detailRequestedId: null,
    _hydrated: true,
    _summaryHydrated: false,
    _recentHistoryHydrated: false,
    _projectsForKpisHydrated: false,
  } as never);
  useDirectionStore.setState({ directions: [{ id: 'dir-a', name: 'Direction A', abbreviation: 'DA' }] } as never);
  useDivisionStore.setState({
    divisions: [{ id: 'div-a', name: 'Division A', abbreviation: 'DivA', directionId: 'dir-a' }],
  } as never);
  useProjectMasterStore.setState({
    projectMasters: [{ id: 'pm1', title: 'Programme froid 2026' }],
    _hydrated: true,
  } as never);
  useDocumentStore.setState({ byDaoId: {} } as never); // caches a DAO's documents for the life of the module
}

/** Mark documents as consulted by a user, the way useDocumentConsultation stores it (the phase gate reads it). */
export function consult(projectId: string, userId: string, documentIds: string[]) {
  localStorage.setItem(
    `document_consultations_${projectId}_${userId}`,
    JSON.stringify(
      documentIds.map(documentId => ({ documentId, userId, consultedAt: NOW.toISOString(), action: 'downloaded' }))
    )
  );
}

export const ALL_STAGES = ORDER;

/**
 * What the user sees, as text: headings, buttons (with state), tabs, form fields and the stubs' prop summaries,
 * in document order. Layout wrappers and class names don't appear, so restructuring markup without changing what
 * is shown leaves the outline unchanged.
 */
export function outline(root: HTMLElement = document.body): string {
  const lines: string[] = [];
  let text: string[] = [];
  const flush = () => {
    if (text.length) {
      lines.push(text.join(' '));
      text = [];
    }
  };
  const label = (el: Element) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (t) text.push(t);
      return;
    }
    if (!(node instanceof HTMLElement) || node.hidden || node.getAttribute('aria-hidden') === 'true') return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'svg') return;
    const role = node.getAttribute('role');
    if (node.dataset.stub) {
      flush();
      lines.push(node.firstChild?.textContent ?? '');
      node.querySelectorAll(':scope > button').forEach(b => lines.push(`  [${b.textContent}]`));
      // what the parent rendered *inside* the stub (children) is part of the screen too
      const rest = Array.from(node.childNodes)
        .slice(1)
        .filter(c => !(c instanceof HTMLButtonElement));
      if (rest.length) {
        lines.push('  children:');
        rest.forEach(visit);
        flush();
      }
      return;
    }
    if (tag === 'button' || role === 'tab' || role === 'button' || tag === 'a') {
      flush();
      const kind = role === 'tab' ? 'tab' : tag === 'a' ? 'link' : 'button';
      const state = [
        (node as HTMLButtonElement).disabled || node.getAttribute('aria-disabled') === 'true' ? 'disabled' : '',
        node.getAttribute('aria-selected') === 'true' || node.getAttribute('data-state') === 'active' ? 'selected' : '',
      ]
        .filter(Boolean)
        .join(',');
      lines.push(`[${kind}: ${label(node)}${state ? ` (${state})` : ''}]`);
      return;
    }
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      flush();
      const el = node as HTMLInputElement;
      const name = el.labels?.[0]?.textContent?.trim() || el.placeholder || el.name || el.id;
      const value = el.type === 'checkbox' || el.type === 'radio' ? (el.checked ? 'checked' : 'unchecked') : el.value;
      lines.push(`[${el.type || tag}: ${name} = ${JSON.stringify(value)}${el.disabled ? ' (disabled)' : ''}]`);
      return;
    }
    const block = /^(h[1-6]|p|div|li|tr|section|header|footer|label|table|thead|tbody|ul|ol|form|article)$/.test(tag);
    if (block) flush();
    if (/^h[1-6]$/.test(tag)) {
      lines.push(`${'#'.repeat(Number(tag[1]))} ${label(node)}`);
      return;
    }
    node.childNodes.forEach(visit);
    if (block) flush();
  };
  visit(root);
  flush();
  return lines.filter(l => l.trim()).join('\n');
}

/** The open dialog, for querying inside it */
export function dialog() {
  const el = document.querySelector('[role="dialog"], [role="alertdialog"]');
  if (!el) throw new Error('no dialog is open');
  return within(el as HTMLElement);
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function flatten(value: unknown, prefix: string, out: Record<string, Json>) {
  if (value instanceof Date) {
    out[prefix] = `Date(${value.toISOString()})`;
    return;
  }
  if (value && typeof value === 'object') {
    const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value);
    if (entries.length === 0) out[prefix] = Array.isArray(value) ? [] : {};
    for (const [k, v] of entries) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return;
  }
  out[prefix] = value === undefined ? '<undefined>' : (value as Json);
}

/**
 * What a PATCH changed relative to the project the view was given: `{ path: [before, after] }` for every leaf
 * that differs, plus the `history` the request carries in full (views send only the new entries).
 */
export function patchDiff(before: Project, patch: Record<string, unknown>) {
  const a: Record<string, Json> = {};
  const b: Record<string, Json> = {};
  const { history, ...rest } = patch;
  const { history: _h, ...was } = JSON.parse(JSON.stringify(before)) as Record<string, unknown>;
  flatten(was, '', a);
  flatten(rest, '', b);
  const changed: Record<string, [Json | '<absent>', Json | '<absent>']> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k]))
      changed[k] = [k in a ? a[k] : '<absent>', k in b ? b[k] : '<absent>'];
  }
  return { changed, history };
}
