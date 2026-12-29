# SIGAO-3 (web)

Next.js 16 App Router, React 19, TypeScript, Tailwind 3, Radix UI, Zustand. UI text is in French.
The DAO workflow (phases, stages, roles ST / SM / CE / SB / SOR / TP / Prestataire) is described in `README.md`.

## Commands

```bash
npm run dev           # dev server on :3000 (turbopack); the API must run on :5010
npm run typecheck     # tsc --noEmit
npm run lint          # ESLint
npm run test:run      # Vitest once (unit, characterization, architecture, a11y tests)
npx vitest run path/to/file.test.ts   # one test file
npm run check:deps    # dependency-cruiser layering rules (known violations are baselined)
npm run format:check  # Prettier
npm run test:e2e      # Playwright (starts dev server if :3000 is free)
npm run test:a11y     # axe WCAG 2.1 AA per role
npm run lint:tokens   # design-token lint
```

Before calling work done: `typecheck`, `lint`, `test:run` and `check:deps` must pass.
For any UI change, also follow `.claude/rules/ui-design.md`, including its browser screenshots at computer, tablet and phone sizes.

## Layout

- `src/app/` routes (App Router). `src/app/api/` holds only a few route handlers (auth, documents, health, users); everything else goes through the `/api` rewrite to the backend.
- `src/components/` with `ui/` (Radix-based primitives), `shared/`, `layout/`, and feature folders.
- `src/lib/` API client (`api.ts`, `api-config.ts`), domain logic and utilities.
- `src/stores/` Zustand stores; `src/hooks/` React hooks; `src/models/` and `src/types/` API shapes.
- Tests sit next to code in `__tests__/` folders; e2e in `e2e/` (scenarios, workflows, visual, a11y baseline).

## Conventions

- Prettier: single quotes, semicolons, width 120, `trailingComma: es5`, `arrowParens: avoid`. A Claude Code hook formats edited files.
- Respect the dependency-cruiser rules in `.dependency-cruiser.cjs`; do not add new entries to the known-violations file to make a check pass.
- Use the design tokens (Tailwind theme) rather than raw colours; `lint:tokens` checks this.
- Keep frontend models in step with `../SIGAO-API/DTOs/` when the API contract changes.

## Do not edit

`.env.local` (secrets), `package-lock.json` (change it only through `npm install`), `.next/`, `coverage/`, `reports/`.
