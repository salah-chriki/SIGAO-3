/**
 * Dependency rules (perf engagement Phase 7, SIGAO-API/perf/REPORT.md). Run: `npm run check:deps`.
 *
 * - no-circular: the 27 cycles that exist today (all through lib/types.ts → lib/document-ownership-context.tsx
 *   → stores/auth-store.ts, SIGAO-API/perf/raw/architecture/web-deps.md) are recorded in
 *   .dependency-cruiser-known-violations.json and tolerated; any new cycle fails. When one of the known
 *   cycles is removed, regenerate the file with `npm run check:deps:baseline` so it can't come back.
 * - no-new-project-list-readers: perf/adr/0002 moved pages off the global "all projects" store. Only the modules
 *   below may import stores/project-store; a new page or component has to fetch the data it shows. Never add one.
 */
const PROJECT_LIST_READERS = [
  // the pages that analyse every project, which ADR 0002 keeps on the full list
  'src/app/dao/new/page\\.tsx',
  'src/app/projects-cadres/\\[id\\]/page\\.tsx',
  'src/app/reports/page\\.tsx',
  // the store's other datasets and its writes, not the project list (the per-view parts are pinned by
  // src/test/architecture/per-view-data.arch.test.ts): the detail page and its role views (detail slot,
  // updateProject), the Admin dashboard (KPIs, recent history), /overview (summary), document editing
  'src/app/dao/\\[id\\]/',
  'src/app/dashboard/components/dashboard\\.tsx',
  'src/app/overview/components/process-overview\\.tsx',
  'src/components/shared/editable-dao-documents\\.tsx',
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
