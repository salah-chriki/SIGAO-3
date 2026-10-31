// StrykerJS ignorer: don't mutate the module path inside `import('…')`.
// Stryker places every mutant inline, so a mutated path (`import("")`) is seen by vite at transform time and
// it tries to load the sandbox root, which crashes the whole run (next/dynamic panels in sm-dao-view.tsx).
// A wrong import path is not behavior a test should have to pin, so these mutants are skipped, not survived.
import { PluginKind, declareValuePlugin } from '@stryker-mutator/api/plugin';

export const strykerPlugins = [
  declareValuePlugin(PluginKind.Ignore, 'import-paths', {
    shouldIgnore(path) {
      const parent = path.parentPath;
      if (path.isStringLiteral() && parent?.isCallExpression() && parent.get('callee').isImport()) {
        return 'module path of a dynamic import';
      }
      if (path.isStringLiteral() && parent?.isImportExpression?.()) {
        return 'module path of a dynamic import';
      }
      return undefined;
    },
  }),
];
