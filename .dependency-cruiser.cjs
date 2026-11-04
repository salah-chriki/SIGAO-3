/**
 * Dependency rules (perf engagement Phase 7, SIGAO-API/perf/REPORT.md). Run: `npm run check:deps`.
 *
 * - no-circular: the 27 cycles that exist today (all through lib/types.ts → lib/document-ownership-context.tsx
 *   → stores/auth-store.ts, SIGAO-API/perf/raw/architecture/web-deps.md) are recorded in
 *   .dependency-cruiser-known-violations.json and tolerated; any new cycle fails. When one of the known
 *   cycles is removed, regenerate the file with `npm run check:deps:baseline` so it can't come back.
 * - no-new-project-list-readers: perf/adr/0002 (PER_VIEW_DATA) moves pages off the global "all projects" store.
 *   Only the modules that read it today may import stores/project-store; a new page or component has to fetch
 *   the data it shows. Remove a module from the list when it is migrated (steps 3–4) — never add one.
 */
const PROJECT_LIST_READERS = [
  // still on the old path until ADR 0002 steps 3–4
  'src/app/dao/\\[id\\]/',
  'src/app/dao/new/page\\.tsx',
  // the Admin dashboard: the store's KPI and recent-history datasets, not the project list (pinned by
  // per-view-data.arch.test.ts); the role dashboards left the list in step 4
  'src/app/dashboard/components/dashboard\\.tsx',
  'src/app/overview/components/process-overview\\.tsx',
  'src/app/projects-cadres/\\[id\\]/page\\.tsx',
  'src/app/reports/page\\.tsx',
  'src/components/shared/editable-dao-documents\\.tsx',
  // both paths behind PER_VIEW_DATA; the per-view parts are pinned by src/test/architecture/per-view-data.arch.test.ts
  'src/app/daos/page\\.tsx',
  // the seam the Admin/Consultant supervision inbox reads through (pinned by per-view-data.arch.test.ts)
  'src/hooks/use-pending-action-input\\.ts',
  // the seam the role home pages read through (step 4, pinned by per-view-data.arch.test.ts)
  'src/hooks/use-dashboard-projects\\.tsx',
  // the store's own plumbing
  'src/hooks/use-projects-dataset\\.ts',
  'src/stores/',
  'src/types/project-store\\.ts',
];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'No new import cycles. Known ones are in .dependency-cruiser-known-violations.json.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-new-project-list-readers',
      severity: 'error',
      comment:
        'perf/adr/0002: pages fetch what they show. Only the listed legacy modules may read the global project list.',
      from: {
        path: '^src/',
        // src/test/ is shared test support (fake backend, harnesses), not a page reading the global list
        pathNot: ['/__tests__/', '\\.test\\.tsx?$', '^src/test/', `^(${PROJECT_LIST_READERS.join('|')})`],
      },
      to: { path: '^src/stores/project-store\\.ts$' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(node_modules|\\.next|e2e)/' },
    // count `import type` too: that's how the known cycles through lib/types.ts are formed
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.d.ts'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
