/**
 * Fitness functions for perf/adr/0002 (SIGAO-API/perf/REPORT.md): the pages moved to per-view data must not go
 * back to the global project store’s full list. No page reads it any more: /projects-cadres/[id] reads its own DAOs
 * (projects/summary?projectMaster=) and /dao/new never used it (10 MB and 12 s for an Admin of 5,000 dossiers).
 *
 * Module-level imports can’t express every rule (dashboard.tsx imports the store for its KPI datasets), so this
 * reads the source with the TypeScript parser: starting from a component, it follows the functions and constants
 * of the same file that it references, and looks for uses of the store there. A detector check on a fixture component
 * (fixtures/reads-project-list.tsx) keeps the detectors from passing vacuously.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '../..');

/** The full project list and its loader on useProjectStore. */
const PROJECT_LIST = new Set(['projects', 'fetchProjects']);

function parse(file: string) {
  const text = fs.readFileSync(path.join(SRC, file), 'utf8');
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

/** Top-level functions and constants by name. */
function topLevel(sf: ts.SourceFile) {
  const decls = new Map<string, ts.Node>();
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name) decls.set(st.name.text, st);
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) decls.set(d.name.text, d);
    }
  }
  return decls;
}

/** `root` plus every same-file declaration it reaches, except the ones in `stopAt`. */
function reachable(file: string, root: string, stopAt: string[] = []) {
  const sf = parse(file);
  const decls = topLevel(sf);
  if (!decls.has(root)) throw new Error(`${file}: no top-level ${root}`);
  const seen = new Set<string>([root]);
  const queue = [root];
  while (queue.length) {
    const visit = (n: ts.Node) => {
      if (ts.isIdentifier(n) && decls.has(n.text) && !seen.has(n.text) && !stopAt.includes(n.text)) {
        seen.add(n.text);
        queue.push(n.text);
      }
      ts.forEachChild(n, visit);
    };
    visit(decls.get(queue.shift()!)!);
  }
  return [...seen].map(name => ({ name, node: decls.get(name)! }));
}

function walk(n: ts.Node, f: (n: ts.Node) => void) {
  f(n);
  ts.forEachChild(n, c => walk(c, f));
}

/** Any mention of useProjectStore. */
function storeUses(fns: { name: string; node: ts.Node }[]) {
  const hits: string[] = [];
  for (const { name, node } of fns) {
    walk(node, n => {
      if (ts.isIdentifier(n) && n.text === 'useProjectStore') hits.push(name);
    });
  }
  return [...new Set(hits)];
}

/** Reads of the full project list: `{ projects } = useProjectStore()`, `useProjectStore().projects`,
 * `useProjectStore.getState().fetchProjects()`, `useProjectStore(s => s.projects)`. */
function projectListReads(fns: { name: string; node: ts.Node }[]) {
  const hits: string[] = [];
  for (const { name, node } of fns) {
    walk(node, n => {
      if (
        ts.isVariableDeclaration(n) &&
        n.initializer?.getText().includes('useProjectStore') &&
        ts.isObjectBindingPattern(n.name)
      ) {
        for (const el of n.name.elements) {
          const key = el.propertyName ?? el.name;
          if (ts.isIdentifier(key) && PROJECT_LIST.has(key.text))
            hits.push(`${name}: { ${key.text} } = ${n.initializer.getText()}`);
        }
      }
      if (
        ts.isPropertyAccessExpression(n) &&
        PROJECT_LIST.has(n.name.text) &&
        n.expression.getText().includes('useProjectStore')
      ) {
        hits.push(`${name}: ${n.getText()}`);
      }
      if (ts.isCallExpression(n) && n.expression.getText() === 'useProjectStore') {
        for (const arg of n.arguments) {
          walk(arg, a => {
            if (ts.isPropertyAccessExpression(a) && PROJECT_LIST.has(a.name.text)) hits.push(`${name}: ${n.getText()}`);
          });
        }
      }
    });
  }
  return hits;
}

describe('(detector check) the detectors find a component that does read the list', () => {
  it('the fixture that reads it', () => {
    const fns = reachable('test/architecture/fixtures/reads-project-list.tsx', 'ReadsProjectList');
    expect(storeUses(fns)).not.toEqual([]);
    expect(projectListReads(fns)).toHaveLength(2);
  });
});

describe('the pages that used to read the full list', () => {
  it('/projects-cadres/[id] reads its own DAOs, not the project store', () => {
    expect(storeUses(reachable('app/projects-cadres/[id]/page.tsx', 'ProjectCadreDetailPage'))).toEqual([]);
  });

  it('/dao/new writes through the store but never reads the list', () => {
    expect(projectListReads(reachable('app/dao/new/page.tsx', 'NewDaoPage'))).toEqual([]);
  });
});

describe('ADR 0002: /reports/delais', () => {
  it('reads its own rows (GET /projects/delay-report), not the project store', () => {
    expect(storeUses(reachable('app/reports/delais/page.tsx', 'MilestoneDelayReportPage'))).toEqual([]);
  });
});

describe('ADR 0002 step 1: /daos', () => {
  it('does not use the project store at all', () => {
    expect(storeUses(reachable('app/daos/page.tsx', 'DaosRoute'))).toEqual([]);
  });
});

describe('ADR 0002 step 2: Admin and Consultant home', () => {
  it('the pending-action input does not use the project store', () => {
    expect(storeUses(reachable('hooks/use-pending-action-input.ts', 'usePendingActionInput'))).toEqual([]);
  });

  it('the supervision inbox does not read the project list', () => {
    expect(projectListReads(reachable('app/dashboard/components/role-home.tsx', 'SupervisionTasks'))).toEqual([]);
  });

  it('the Admin overview (/reports) does not read the project list', () => {
    expect(projectListReads(reachable('components/admin/dashboard/overview.tsx', 'AdminOverview'))).toEqual([]);
  });
});

describe('ADR 0002 step 3: the detail page', () => {
  it('the page (and the content it renders) does not read the project list', () => {
    expect(projectListReads(reachable('app/dao/[id]/page.tsx', 'DaoDetailsPage'))).toEqual([]);
  });
});

describe('ADR 0002 step 4: the role home pages', () => {
  it('the dashboard projects seam does not use the project store', () => {
    expect(storeUses(reachable('hooks/use-dashboard-projects.tsx', 'DashboardProjectsProvider'))).toEqual([]);
    expect(storeUses(reachable('hooks/use-dashboard-projects.tsx', 'useDashboardProjects'))).toEqual([]);
  });

  it('the role inbox does not use the project store', () => {
    expect(storeUses(reachable('app/dashboard/components/role-home.tsx', 'MyTasks'))).toEqual([]);
  });

  it.each(['st', 'ce', 'sb', 'sor', 'tp'])('the %s dashboard does not use the project store', role => {
    const file = `app/dashboard/components/${role}-dashboard.tsx`;
    expect(storeUses(reachable(file, topLevelDefaultName(file)))).toEqual([]);
  });

  it('the SM board (the "Par étape" view of /daos) does not use the project store', () => {
    expect(storeUses(reachable('components/shared/stage-board.tsx', 'StageBoard'))).toEqual([]);
  });

  it('the dashboard page does not load the project list', () => {
    expect(storeUses(reachable('app/dashboard/page.tsx', 'DashboardPage'))).toEqual([]);
    expect(fs.readFileSync(path.join(SRC, 'app/dashboard/page.tsx'), 'utf8')).not.toContain('useProjectsDataset');
  });
});

function topLevelDefaultName(file: string) {
  const sf = parse(file);
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name && st.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword))
      return st.name.text;
  }
  throw new Error(`${file}: no default-exported function`);
}
