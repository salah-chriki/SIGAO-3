/**
 * Fitness functions for perf/adr/0002 (PER_VIEW_DATA, SIGAO-API/perf/REPORT.md): the code paths already migrated
 * to per-view data must not go back to the global project store.
 *
 * Module-level imports can't express this (each file keeps its old path next to the new one until the flag is
 * removed), so this reads the source with the TypeScript parser: starting from a component, it follows the
 * functions and constants of the same file that it references, and looks for reads of the store there.
 * Each rule also checks that the old path in the same file *is* flagged, so the detector can't pass vacuously.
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

describe('ADR 0002 step 1: /daos with PER_VIEW_DATA', () => {
  const file = 'app/daos/page.tsx';

  it('the server-paged page does not use the project store at all', () => {
    expect(storeUses(reachable(file, 'ServerPagedDaosPage'))).toEqual([]);
  });

  it('(detector check) the old page does', () => {
    expect(storeUses(reachable(file, 'AdminDaosPage'))).toContain('AdminDaosPage');
  });
});

describe('ADR 0002 step 2: Admin dashboard with PER_VIEW_DATA', () => {
  it('(detector check) the seam holds the old path', () => {
    expect(projectListReads(reachable('hooks/use-pending-action-input.ts', 'usePendingActionInput'))).not.toEqual([]);
  });

  it('the supervision inbox at the top of the Admin home reads it only through the same seam', () => {
    expect(
      projectListReads(
        reachable('app/dashboard/components/role-home.tsx', 'SupervisionTasks', ['usePendingActionInput'])
      )
    ).toEqual([]);
  });

  it('the Admin dashboard does not read the project list', () => {
    expect(projectListReads(reachable('app/dashboard/components/dashboard.tsx', 'Dashboard'))).toEqual([]);
  });

});

describe('ADR 0002 step 4: the role home pages with PER_VIEW_DATA', () => {
  it('(detector check) the seam holds the old path', () => {
    expect(projectListReads(reachable('hooks/use-dashboard-projects.tsx', 'useDashboardProjects'))).not.toEqual([]);
  });

  it('the provider of the seam (the flag-on path) does not read the project list', () => {
    expect(storeUses(reachable('hooks/use-dashboard-projects.tsx', 'DashboardProjectsProvider'))).toEqual([]);
  });

  it('the role inbox reads it only through the seam', () => {
    expect(storeUses(reachable('app/dashboard/components/role-home.tsx', 'MyTasks'))).toEqual([]);
  });

  it.each(['st', 'sm', 'ce', 'sb', 'sor', 'tp'])('the %s dashboard reads it only through the seam', role => {
    const file = `app/dashboard/components/${role}-dashboard.tsx`;
    expect(storeUses(reachable(file, topLevelDefaultName(file)))).toEqual([]);
  });

  it('the dashboard page does not load the project list', () => {
    expect(storeUses(reachable('app/dashboard/page.tsx', 'DashboardPage'))).toEqual([]);
    expect(fs.readFileSync(path.join(SRC, 'app/dashboard/page.tsx'), 'utf8')).not.toContain('useProjectsDataset');
  });
});

describe('ADR 0002 step 3: the detail page with PER_VIEW_DATA', () => {
  const file = 'app/dao/[id]/page.tsx';

  it('the per-view detail page (and the content it renders) does not read the project list', () => {
    expect(projectListReads(reachable(file, 'PerViewDaoDetailsPage'))).toEqual([]);
  });

  it('(detector check) the old detail page does', () => {
    expect(projectListReads(reachable(file, 'ListDaoDetailsPage'))).not.toEqual([]);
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
