#!/usr/bin/env node
/**
 * Spacing lint: walks every .tsx in src/ (tests and stories excluded) with the TypeScript parser and reports spacing
 * that fights the design system. Each rule exists because the pattern produced a visible inconsistency.
 *
 *  doubled-gap      an icon/child with mr-N or ml-N inside a primitive that already spaces its children with gap
 *                   (Button gap-2, DropdownMenuItem gap-2, Badge/StatusBadge gap-1, SelectTrigger gap-2): 8 px became 16.
 *  margin-in-stack  a child with mt-/mb-/my- (or ml-/mr-/mx- in a row) whose parent already spaces with space-y/gap:
 *                   the two add up, so this child sits further away than its siblings.
 *  space-x          space-x-* (breaks on wrap and with hidden children): use gap-*.
 *  card-padding     CardHeader/CardContent/CardFooter with their padding overridden: cards stop sharing one inset.
 *  dialog-padding   DialogContent/AlertDialogContent with p-* overridden.
 *  off-grid         a spacing step off the 4 px grid (5, 7, 9, 11…) or an arbitrary [..] spacing value.
 *
 * Usage: node scripts/design-audit/spacing-lint.mjs [--json out.json] [--rule doubled-gap]
 * Exit code 1 when anything is found (so it can gate CI once the backlog is cleared).
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const args = process.argv.slice(2);
const arg = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const SKIP = [/__tests__/, /\.test\.tsx$/, /\.stories\.tsx$/, /[\\/]test[\\/]/, /[\\/]docs[\\/]/];

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.tsx') && !SKIP.some(r => r.test(p))) acc.push(p);
  }
  return acc;
}

// Primitives whose own classes already put a gap between their children
const GAPPED = { Button: 2, DropdownMenuItem: 2, DropdownMenuSubTrigger: 2, Badge: 1, StatusBadge: 1, SelectTrigger: 2 };
const CARD_PARTS = new Set(['CardHeader', 'CardContent', 'CardFooter']);
const DIALOGS = new Set(['DialogContent', 'AlertDialogContent']);
const OFF_GRID = new Set(['5', '7', '9', '11', '13', '15', '18', '22']);
const GUTTER_OK = /\b(sm:|lg:|3xl:)?px-(12|14|18)\b/; // the page gutters (page-frames.ts)

/** Every string literal / template piece inside a className attribute value (handles cn(), ternaries, &&). */
function classStrings(expr) {
  const out = [];
  const visit = n => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) out.push(n.text);
    else if (ts.isTemplateExpression(n)) {
      out.push(n.head.text);
      n.templateSpans.forEach(s => out.push(s.literal.text));
      n.templateSpans.forEach(s => visit(s.expression));
    } else ts.forEachChild(n, visit);
  };
  visit(expr);
  return out.join(' ').split(/\s+/).filter(Boolean);
}

function tagName(el) {
  const t = ts.isJsxElement(el) ? el.openingElement.tagName : el.tagName;
  return t.getText();
}
function attrs(el) {
  return ts.isJsxElement(el) ? el.openingElement.attributes : el.attributes;
}
function classesOf(el) {
  for (const a of attrs(el).properties) {
    if (ts.isJsxAttribute(a) && a.name.getText() === 'className' && a.initializer) {
      const init = a.initializer;
      return ts.isStringLiteral(init) ? init.text.split(/\s+/).filter(Boolean) : classStrings(init.expression ?? init);
    }
  }
  return [];
}
const base = c => c.split(':').pop().replace(/^!/, '');
const hasStack = cls => cls.some(c => /^(space-y|gap|gap-y)-(?!0\b)/.test(base(c)));
const hasRowGap = cls => cls.some(c => /^(space-x|gap|gap-x)-(?!0\b)/.test(base(c)));
const isRow = cls => cls.some(c => base(c) === 'flex' || base(c) === 'inline-flex') && !cls.some(c => base(c) === 'flex-col');

const findings = [];
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const report = (rule, node, detail) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
    findings.push({ rule, file: rel, line: line + 1, detail });
  };

  const visit = (node, parentEl) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = tagName(node);
      const cls = classesOf(node);
      const spacing = cls.filter(c => /^-?(m|p)[xytblr]?-|^(space-[xy]|gap(-[xy])?)-/.test(base(c)));

      if (parentEl) {
        const pName = tagName(parentEl);
        const pCls = classesOf(parentEl);
        const sideMargins = cls.filter(c => /^-?m[lr]-(?!auto)/.test(base(c)));
        if (GAPPED[pName] && sideMargins.length) report('doubled-gap', node, `<${name} ${sideMargins.join(' ')}> in <${pName}>`);
        const vMargins = cls.filter(c => /^-?m[tby]-(?!auto)/.test(base(c)));
        if (vMargins.length && hasStack(pCls) && !isRow(pCls))
          report('margin-in-stack', node, `<${name} ${vMargins.join(' ')}> in stack <${pName} ${pCls.filter(c => /space-y|gap/.test(c)).join(' ')}>`);
        if (!GAPPED[pName] && sideMargins.length && isRow(pCls) && hasRowGap(pCls))
          report('margin-in-stack', node, `<${name} ${sideMargins.join(' ')}> in row <${pName} ${pCls.filter(c => /space-x|gap/.test(c)).join(' ')}>`);
      }
      const sx = cls.filter(c => /^space-x-/.test(base(c)));
      if (sx.length) report('space-x', node, `<${name} ${sx.join(' ')}>`);
      if (CARD_PARTS.has(name)) {
        const pad = cls.filter(c => /^p[xytblr]?-/.test(base(c)));
        if (pad.length) report('card-padding', node, `<${name} ${pad.join(' ')}>`);
      }
      // CardContent/CardFooter keep their top padding only as the card's first child (first:pt-*). Wrapped in a
      // fieldset/form, or placed after something that is not a CardHeader, that guess is wrong.
      if ((name === 'CardContent' || name === 'CardFooter') && parentEl) {
        const pName = tagName(parentEl);
        const siblings = (ts.isJsxElement(parentEl) ? parentEl.children : []).filter(k => ts.isJsxElement(k) || ts.isJsxSelfClosingElement(k));
        const prev = siblings[siblings.indexOf(node) - 1];
        if (pName !== 'Card' && !prev && !cls.includes('first:pt-0')) report('card-body-context', node, `<${name}> is first inside <${pName}>, not <Card>`);
        // a fieldset/form before it wraps an earlier CardContent; *TitleSkeleton / *HeaderSkeleton render a CardHeader
        if (prev && !/^(CardHeader|CardContent|fieldset|form)$|HeaderSkeleton$|TitleSkeleton$/.test(tagName(prev)))
          report('card-body-context', node, `<${name}> follows <${tagName(prev)}>, not a CardHeader`);
      }
      if (DIALOGS.has(name)) {
        const pad = cls.filter(c => /^p[xytblr]?-/.test(base(c)));
        if (pad.length) report('dialog-padding', node, `<${name} ${pad.join(' ')}>`);
      }
      const off = spacing.filter(c => {
        if (GUTTER_OK.test(c)) return false;
        const v = base(c).split('-').pop();
        return OFF_GRID.has(v) || v.startsWith('[');
      });
      if (off.length) report('off-grid', node, `<${name} ${off.join(' ')}>`);

      const nextParent = node;
      const kids = ts.isJsxElement(node) ? node.children : [];
      kids.forEach(k => visit(k, nextParent));
      // attributes may hold JSX too (e.g. icon={<X/>}); those have no layout parent here
      ts.forEachChild(attrs(node), k => visit(k, undefined));
      return;
    }
    if (ts.isJsxFragment(node)) {
      node.children.forEach(k => visit(k, parentEl));
      return;
    }
    // {cond && <X/>} and {list.map(() => <X/>)} keep the enclosing element as layout parent
    if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node) || ts.isBinaryExpression(node) || ts.isConditionalExpression(node)) {
      ts.forEachChild(node, k => visit(k, parentEl));
      return;
    }
    if (parentEl && (ts.isCallExpression(node) || ts.isArrowFunction(node) || ts.isBlock(node) || ts.isReturnStatement(node))) {
      ts.forEachChild(node, k => visit(k, parentEl));
      return;
    }
    ts.forEachChild(node, k => visit(k, undefined));
  };
  visit(sf, undefined);
}

const only = arg('rule');
const shown = only ? findings.filter(f => f.rule === only) : findings;
const byRule = {};
for (const f of shown) (byRule[f.rule] ??= []).push(f);
for (const [rule, list] of Object.entries(byRule)) {
  console.log(`\n## ${rule} (${list.length})`);
  for (const f of list) console.log(`${f.file}:${f.line}  ${f.detail}`);
}
console.log(`\n${shown.length} finding(s)`);
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(shown, null, 2));
process.exit(shown.length ? 1 : 0);
