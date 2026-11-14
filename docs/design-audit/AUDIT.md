# SIGAO-3 visual consistency: audit, application, proof

Date: 8 Nov 2026 · Scope: `src/` (258 files, excluding tests, stories and docs) · Screens: 39 states (29 routes/states, 4 DAO tabs, 6 open overlays) × 375 / 1280 / 1440 px = 115 captures

**Status: Phases 1, 2 and 3 done. Results in §7.** Nothing committed.
§1–§6 are the audit and the approved proposal (v2: complete inventory + your decisions).

## How to reproduce

```bash
node scripts/design-audit/style-values.mjs --label before   # source counts → docs/design-audit/style-values.before.{json,md}
node scripts/design-audit/seed-worst-case.mjs               # LOCAL API only: 24 DAOs, long accented titles, 16 lots, 12-digit budgets
node scripts/design-audit/screenshots.mjs --label before    # dev server + API → out/before/*.png + rendered.json (DOM checks + axe on every capture)
node scripts/design-audit/inventory.mjs --label before      # → out/before/inventory.{json,md}: every problem, its screens, its file:line
node scripts/design-audit/review-page.mjs                   # → out/review.html (side by side, top 10, full inventory)
```

The API reads its database from the command line: `dotnet run --launch-profile http -- "--ConnectionStrings:DefaultConnection=Server=.\SQLEXPRESS01;Database=SIGAO_DB_RUN;Trusted_Connection=True;TrustServerCertificate=True"`.

`docs/design-audit/out/` is gitignored because it contains screenshots and seed ids. The script that does the counting is versioned, so the "after" counts in Phase 3 use exactly the same method.

---

## 1. Measured drift

| Category | Distinct values today | Target | Main drift |
| --- | ---: | ---: | --- |
| Font sizes | 11 (incl. `text-[13px]`, `text-[10px]`, `text-[0.8rem]`) | 7 | 3 arbitrary sizes; `text-4xl` used only for page titles |
| Weights | 4 (normal, medium, semibold, bold ×35) | 3 | `bold` and `semibold` used interchangeably for titles |
| Line heights | 5 + implicit | 1 per size | `leading-none` on 8 titles clips accents |
| Letter spacing | 4 | 2 | `wide`/`wider`/`widest` for the same overline |
| Spacing | 116 | ~14 steps | 2/6/10 px values (`0.5`, `1.5`, `2.5`) ×90; gutters `px-[49px] / [57px] / [73px]` |
| Radii | 7 rendered values: 4, 8, 10, 12 px, full… | 3 + full | `rounded` (4 px) ×19 next to `rounded-sm` (8 px) and `rounded-md` (10 px) |
| Shadows | 8 | 3 | `md`, `xl`, `2xl`, `shadow`, arbitrary `shadow-[0_1px_0_…]` |
| Border widths | 12 | 2 | `border-2` ×18, `border-l-4`, `border-t-4` decorative stripes |
| Opacity steps on colours | 10 (/5 … /95) | 2 (subtle, hover) | `bg-primary/5`, `/10`, `/20` all mean "tint" |
| Raw palette colours | 66 distinct, 120 uses | 0 | `text-gray-900`, `text-red-500`, `bg-blue-50`… in document management |
| Raw colour literals | 7 | 0 | 6 hex values in the direction chart, `#1a2332` in `layout.tsx` |
| Arbitrary `[…]` values | 58 distinct, 102 uses | layout only (whitelist) | see `style-values.before.md` |
| Button heights | 6 (24, 28, 32, 36, 40, 44 px) | 3 | `className="h-8"` / `h-7` / `h-11` overrides |
| Badges | 75 `<Badge>` (22 with overridden classes) vs 14 `StatusBadge` | 1 component per meaning | see finding 1 |

Contrast measured from `globals.css` (light theme). Failures:
`text-warning` on white **2.08**, `phase-preparation` on its tint **2.01**, `phase-payment` **2.91**, `phase-execution` **4.27**, `chart-2` on tint **2.47**, `chart-1` on tint **3.90**, `success` on `success/10` **4.48**.
(`muted-foreground/50` is 2.09, but it's only used on decorative icons, so it's not a failure.)

Unused tokens: all 8 `sidebar-*` tokens. Duplicate tokens: `accent` = `primary` = `info` = `ring` (same HSL), and `secondary` = `muted`.

### Merges (value → token)

| Today | → Token |
| --- | --- |
| `text-[13px]`, `text-[0.8rem]` | `text-sm` (14) |
| `text-[10px]` | `text-xs` (12) |
| `text-4xl` page titles, `text-3xl` KPIs | `text-3xl` (30) page title · `text-2xl` (24) KPI figure |
| `CardTitle text-2xl` | `text-lg` (18), section titles stay at `text-xl` (20) |
| `font-bold` | `font-semibold` |
| `tracking-wider` / `widest` / `wide` | `tracking-wide` (overline only) |
| `0.5` / `1.5` / `2.5` spacing | `1` / `2` / `2` or `3` (4 px grid). Exception: `py-0.5` inside the badge primitive, frozen there |
| `px-[49px] / [57px] / [73px]` | `px-12 / px-14 / px-18` (48 / 56 / 72 px, ±1 px; the header uses the same constant) |
| `rounded` (4 px), `rounded-sm` (8 px) | `rounded-sm` = 4 px |
| `rounded-md` (10 px) | `rounded-md` = 8 px |
| `rounded-lg` (12 px) | unchanged, 12 px |
| `shadow`, `shadow-md` | `shadow-sm` |
| `shadow-xl`, `shadow-2xl`, `shadow-[0_1px_0_…]` | `shadow-lg` (overlays) · sticky header: `border-b` |
| `border-2`, `border-l-4`, `border-t-4` | `border` (1 px) · `border-2` reserved for the selected state |
| `bg-X/5`, `bg-X/10`, `bg-X/20` | `bg-X-subtle` (one token per role) |
| `border-X/20…/50` | `border-X-subtle` |
| `hover:bg-X/80`, `/90` | `hover:bg-X-hover` |
| `accent`, `info` | `primary` (same colour) · `accent` gets back its shadcn meaning (hover surface) = `muted` |
| `text-warning` as text | `text-warning-text` |
| `text-phase-*`, `text-chart-*` as text | `text-foreground` + a role-coloured icon/dot |
| `gray-900/600` | `foreground` / `muted-foreground` |
| `red-*`, `green-*`, `blue-*`, `orange-*`, `amber-*` | `danger`, `success`, `primary`, `warning` (+ `-subtle`, `-text`) |
| 6 hex chart colours | `chart-1…5` |

### Inconsistent components

- **Badges**: `Badge` + `stageVariantMap` (solid), `StatusBadge`/`StageBadge` (tint + icon), local colour maps in `projects-cadres/[id]`, `reports`, `history-log`.
- **Page title**: `PageHeader` is used by only 1 page. Seven pages hand-code an `h1` at 36 px, two have no `h1`.
- **Buttons**: 6 heights; `ghost` hovers in blue while `outline` hovers in grey; `warning` and `accent` variants have no clear role.
- **Input vs Select**: same height, but the select trigger shows placeholders in `text-foreground` (the input uses `muted-foreground`), and its chevron is at `opacity-50` (contrast ~2:1).
- **Empty states**: 4 designs (finding 9).
- **Alerts**: `Alert` (border/50, tint/5) vs the form error summary (`border-2`, tint/5) vs the inline login error. Three different borders.

---

## 2. The 10 most visible problems

Crops are in `out/findings/`; full context is on `out/review.html#top10`.

1. **One stage, four looks.** "Elaboration" is a solid amber badge in the DAO list, a neutral pill with an icon in "Mes tâches", a chart-1 blue pill on the project-cadre page, and blue text in the kanban. The maps contradict each other: Elaboration is `warning` in one and `neutral` in another; CLOSED is `secondary` in one and `success` in another.
   `src/lib/organization.ts:37` · `src/components/ui/status-badge.tsx:62` · `src/app/projects-cadres/[id]/page.tsx:27` · `src/app/daos/page.tsx:163`
2. **Titles have no hierarchy.** Page titles are 36 px on 7 pages and 30 px on the dashboard; Projets and Utilisateurs have no `h1`. CardTitle is 24 px, the same size as section titles. The ST dashboard stacks two page titles.
   `src/app/daos/page.tsx:340` · `src/components/ui/page-header.tsx:61` · `src/components/ui/card.tsx:19`
3. **Accented capitals are clipped.** `leading-none` plus `truncate` cuts off the accent on "É" ("Élaboration du DAO", the "Élaboration" kanban column).
   `src/components/ui/card.tsx:19` · `dialog.tsx:72` · `label.tsx:9` · `src/components/shared/task-inbox.tsx:166`
4. **10 of 29 screens scroll horizontally at 375 px.** At that width the ST dashboard is 1,765 px wide: a `truncate` title inside a flex/grid item without `min-w-0`. WCAG 1.4.10.
   `src/components/ui/card.tsx:19` · `src/components/shared/project-card.tsx:91` · `src/app/projects-cadres/page.tsx`
5. **Amber text and chart-colour text below 4.5:1** (2.0 to 4.48:1). The worst case, at 2.08:1, is "Consultez les documents restants".
   `src/app/dao/[id]/components/consultation-checklist.tsx:149` · `src/lib/lifecycle-phases.ts:31` · `src/app/reports/page.tsx:283`
6. **Amounts don't line up and change format.** Digits are proportional, decimals vary (`60 000 003`, `16 500 001,5`, `34 500 002,25`), and inputs show raw `128450375.5`. There are 26 ad-hoc `toLocaleString` calls.
   `src/app/dao/[id]/components/lots-list.tsx:58` · `dao-details.tsx:136`
7. **"Disabled" looks like a different variant.** `opacity-50` turns a disabled destructive button into a soft pink button. Read-only values ("DAF") drop to ~2.4:1.
   `src/components/ui/button.tsx:9` · `src/components/ui/input.tsx:11`
8. **Colour decorates instead of meaning anything.** Each KPI has its own colour for the stripe, title and figure; the phase tracker uses four background tints. The red "Actions requises" alarms for no reason.
   `src/components/admin/dashboard/dashboard-kpis.tsx:28` · `src/lib/lifecycle-phases.ts:29`
9. **Four ways to say "nothing here"** (dashboard, inbox, kanban, lists, the last in Title Case "Aucun Résultat").
10. **Elevation and borders follow no rule.** Project cards combine `shadow-md`, `hover:shadow-xl` and an amber `border-t-4`; the primary button gains a shadow on hover; the CE decision card floats with `shadow-lg` inside the page.
    `src/components/shared/project-card.tsx:91` · `src/components/ui/button.tsx:13`

---

## 3. Complete inventory

Sources:
- **Machine checks** on all 115 captures:
  - `rendered-checks.mjs` measures computed styles in the DOM: clipped text, clipped accents, sizes below 12/14 px, tap targets under 24 px, headings, digits, spacing off the 4 px grid, overflow, controls with no accessible name, copy.
  - axe adds WCAG 2.2 A/AA.
  - Result: **199 distinct problems (rule × element) across 28 rules.** Each one, with its screens and `file:line`, is in `out/before/inventory.md`.
- **Manual review** of each capture, including the tabs and overlays. That adds the problems a rule can't see: inconsistencies between screens, visual weight, semantics.
- **Source review** of the primitives in `src/components/ui` for hover, focus, active, disabled, loading and error states. A screenshot can't show these.

`[S]` = fixed by the token/primitive work in Phase 2 · `[P]` = in scope by your decision (PageHeader, copy, login error) · `[F]` = flagged only (§4).

### 3.1 Machine checks: summary

| Severity | Rule | Elements | Screens | Status |
| --- | --- | ---: | ---: | --- |
| high | axe `color-contrast` | 20 | 33 | [S] |
| high | axe `button-name`: icon buttons with no accessible name (bell, carousel ‹ ›, date pickers, toast close, lot actions) | 16 | 40 | [F] a11y |
| high | Content wider than the screen at 375 px (WCAG 1.4.10) | 10 | 14 | [S] (`min-w-0`, `flex-wrap` in the primitives) |
| high | Text truncated or clipped vertically (`leading-none` + `truncate`) | 8 | 91 | [S] |
| high | Clipped accents/descenders | 1 component (`CardTitle`) | 46 | [S] |
| high | axe `aria-hidden-focus`, `aria-allowed-attr`, `aria-prohibited-attr`: account menu (a `div` acting as trigger) | 9 | 84 | [F] a11y |
| high | Account-menu trigger can't be reached by keyboard | 1 | 94 | [F] a11y |
| high | Tap targets under 24 px (dialog close 16×16, single-line links 18–20 px tall) | 5 | 23 | [S] for the close button / [F] for links |
| high | axe `label`: read-only Direction/Division fields not linked to their label | 4 | 9 | [F] a11y |
| high | axe `link-name`: links with no text (recent activity, admin) | 5 | 4 | [F] a11y |
| high | axe `scrollable-region-focusable`: tables you can't scroll by keyboard (overview, mobile dossier) | 2 | 6 | [F] a11y |
| high | axe `svg-img-alt`: Recharts pie chart | 1 | 4 | [F] a11y |
| medium | Same heading level at different sizes (h2: 20/30 px; h3: 14/16/18/20/24 px) | 12 combinations | 55 | [S]+[P] |
| medium | No `h1` (17 states: auth, Projets, Utilisateurs, profile, overview, not-found pages) | — | 51 | [P] PageHeader |
| medium | Disabled shown only by opacity (all auth submit buttons, read-only DAF/DRH, division select) | 4 | 61 | [S] |
| medium | Table content below 14 px (stage badges, overview counters, "> DSI", report metadata) | 5 | 30 | [S] |
| medium | Text at 10 px ("MANQUANT", "OBLIGATOIRE POUR LES RÉVISIONS", chart ticks) | 3 | 16 | [S] |
| medium | Proportional digits / amount not right-aligned | 3 | 18 | [S] |
| low | Spacing off the 4 px grid (2/6/10 px, 49/57/73 px gutters) | 77 | 115 | [S] |
| low | Heading level skipped (h1→h3 Appels d'offres/Rapports; h3→h5 `AlertTitle`) | 3 | 24 | [S]+[P] |
| low | Copy: "Elaboration" without its accent (48 screens), mixed `'`/`’` (76), "..." (48), Title Case (50) | 4 | 76 | [P] |

**Values actually rendered** (all screens). Compare with the 7 / 3 / 3 / 3 targets in §5:
10 font sizes (10, 12, **13**, 14, 16, 18, 20, 24, 30, 36 px) · 4 weights (700 on 887 elements) · **23** size/line-height pairs (14/14, 20/20, 24/24 from `leading-none`) · 9 letter spacings · **13** text colours, **33** backgrounds (10 transparency levels of the same blue/grey) · 19 border colours · 5 radii (10 px ×2,887, 12, 8, 4, full) · 8 shadows · 8 border combinations (`4px 1px 1px 1px` ×426 = top stripes) · 15 paddings (57 px gutter) · 14 gaps · **10 control heights** (16 → 44 px).

### 3.2 Typography and hierarchy

| # | Problem | Where | |
| --- | --- | --- | --- |
| T1 | Page title at 36 px on 7 pages, 30 px via `PageHeader` on the dashboard, missing on 17 states (a 24 px `CardTitle` stands in) | `daos/page.tsx:340`, `dao/new/page.tsx:490`, `reports/page.tsx:304`, `users/manage/page.tsx:373`, `projects-cadres/[id]/page.tsx:89`, `dao/[id]/page.tsx:217`; `page-header.tsx:61` | [S][P] |
| T2 | `CardTitle` = 24 px, same as section titles, overridden 18 times (3xl, xl, base, sm) | `ui/card.tsx:19` | [S] |
| T3 | `leading-none` + `truncate` clip the accents: "Ėlaboration du DAO", "Ėchéancier Prévisionnel", kanban "Ėlaboration" | `ui/card.tsx:19`, `task-inbox.tsx:166`, `dialog.tsx:72`, `label.tsx:9`, `alert.tsx:35` | [S] |
| T4 | Long titles cut with no way to read them: "Réinitialisation de mot de p…" (admin h1), "Analyse Détaillée par ap…" (reports, mobile), DAO title in the Dossier tab, lot descriptions | `users/reset-password/page.tsx`, `reports/page.tsx`, `dao-details.tsx`, `lots-list.tsx` | [S] |
| T5 | Project cards: title cut to ~25 characters at 1440 px, while the wide-screen grid has room | `shared/project-card.tsx:91` | [S] (`line-clamp-2`) |
| T6 | Long DAO/project titles become 4–7 lines at 36 px (1440) and 30 px (375); the back button floats at mid-height | `dao/[id]/page.tsx:217`, `projects-cadres/[id]/page.tsx:89` | [S] (30/24 px + `line-clamp-3`) [P] |
| T7 | 13 px text (615 elements) in "Documents du DAO" | `dao-documents-v2/documents-section.tsx:201,368,401,497` | [S] |
| T8 | 3 overline styles: "PIÈCES REQUISES" (12 px, semibold), "OBLIGATOIRE…" (10 px, wider, pill), "MANQUANT" (10 px, bold, opacity-70) | `documents-section.tsx`, `ce-dao-view.tsx:311`, `document-checklist.tsx:93` | [S] |
| T9 | Bold (700) next to semibold (600) for titles of the same level | 35 `font-bold` | [S] |
| T10 | The only italic in the app: contract-signing dates | `sm-dao-actions/*` (16 `italic`) | [S] |
| T11 | Same text, two sizes in one cell: "SG" 14 px + "> DSI" 12 px | `users/page.tsx`, `ao-actors.tsx:84` | [S] |

### 3.3 Colour and meaning

| # | Problem | Where | |
| --- | --- | --- | --- |
| C1 | **Stage in 5 styles**: solid amber badge (DAO list, status strip, history), neutral pill + icon (Mes tâches), chart-1 tinted pill (project-cadre), blue text (kanban, stepper), coloured counters in the overview (Elaboration = **red**) | `organization.ts:37`, `status-badge.tsx:62`, `projects-cadres/[id]/page.tsx:27`, overview | [S] |
| C2 | **Role in 3 styles**: grey pill (users), solid blue "ST" (history), grey mini-pill under the initiator (DAO list) | `history-log.tsx:25`, `users/page.tsx`, `daos/page.tsx` | [S] |
| C3 | Priority "Élevée": red tint (projects) vs neutral outline (Dossier tab) | `projects-cadres/*`, `dao-details.tsx` | [S] |
| C4 | Yes/active status: "Actif" in solid primary (profile) vs "Oui" in success tint (projects) | `profile/page.tsx`, `projects-cadres/page.tsx` | [S] |
| C5 | KPIs: stripe, title and figure coloured differently with no meaning; red "Actions requises" | `admin/dashboard/dashboard-kpis.tsx:28` | [S] |
| C6 | Phase tracker: 4 tints, and a phase title's colour changes meaning (amber = in progress in Préparation, green = done, blue = in progress in Passation) | `lib/lifecycle-phases.ts:29` | [S] |
| C7 | Contrast < 4.5:1 (axe): phase titles 2.01, `text-warning` 2.08, "MANQUANT" 3.71, chart-1 tint 3.89, `destructive/20` badge 4.15, `slate-500` 4.34, **primary on `primary/10` over a muted background 4.39** (lot pill, kanban counter), success tint 4.48 | see `inventory.md` | [S] |
| C8 | Select/menu items highlight in **solid blue** on hover, because the `accent` token = `primary` (in shadcn, `accent` is a grey surface) | `globals.css` `--accent`, `select.tsx`, `dropdown-menu.tsx` | [S] |
| C9 | Destructive confirmation "Supprimer" in a blue button | `users/page.tsx:309` | [S] (`AlertDialogAction variant`) |
| C10 | Link titles sometimes blue (dashboard, projects, reports), sometimes black (DAO list), sometimes a blue button (Dossier tab) | `daos/page.tsx`, `task-inbox.tsx`, `dao-details.tsx` | [S] |
| C11 | Unauthorized page: blue→red gradient background, the only one in the app | `unauthorized/page.tsx:10` | [S] |
| C12 | Raw palette colours: notification counter `bg-red-500`, destructive toast `red-300/400/600`, document management (120 uses, partly hidden behind the v2 flag) | `notifications-popover.tsx:35`, `toast.tsx`, `shared/document-management/*` | [S] |

### 3.4 Layout and reflow (sizing fixes, no structural change)

| # | Problem | Where | |
| --- | --- | --- | --- |
| L1 | At 375 px, 14 captures scroll sideways: dashboard 1,765 px (project cards), DAO list 553 (card title), Projets 470 / Utilisateurs 498 ("Créer…" button), DAO 496 ("Soumettre" button), CE 486 (decision card), Dossier tab 921 (project link), Échéancier 464, profile 404, overview 380 | `card.tsx:19`, `project-card.tsx:88`, page card headers | [S] |
| L2 | DAO tabs at 375 px: "Échéancier" and "Historique" wrap onto a 2nd row, outside the grey tab track | `dao/[id]/components/dao-tabs.tsx:58`, `ui/tabs.tsx` | [S] |
| L3 | Reports at 375 px: filter labels stick out of the filter panel on the left, the select on the right | `reports/page.tsx` (filters) | [S] |
| L4 | Card header icon shrinks to 8–12 px on mobile (Projets, Utilisateurs) | `projects-cadres/page.tsx`, `users/page.tsx` | [S] |
| L5 | Profile: the name overflows its card even at 1280 px | `profile/page.tsx` | [S] |
| L6 | White band under short pages (`html` has no background) | `globals.css` | [S] |
| L7 | Tables: initiator column wraps to 5 lines; header alignment mixed (centred / left) | `daos/page.tsx`, `projects-cadres/page.tsx` | [S] |

### 3.5 Components and states (by primitive)

| Primitive | Problems found | |
| --- | --- | --- |
| **Button** | 10 rendered heights (16 → 44 px) via `h-7/h-8/h-11` overrides; `default` gains a shadow on hover; no `active:` state anywhere in `ui/`; disabled = `opacity-50` (a disabled destructive button looks like a soft pink variant); `asChild` + `loading` shows no spinner; `warning` and `accent` variants have no role | [S] |
| **Input** | Disabled = opacity (read-only values unreadable); no hover; the error state depends on `invalidFieldClass` (opt-in), so fields outside `FormField` have no red border; `text-sm` on mobile (iOS zooms below 16 px) while Textarea switches to `text-base` | [S] |
| **Select** | `focus:` instead of `focus-visible:` (ring on mouse click, unlike Input); chevron at `opacity-50` (~2:1); placeholder in `foreground`; no error variant; solid-blue items (C8); menu `shadow-md` vs dropdown `shadow-lg` | [S] |
| **Textarea** | `text-base md:text-sm`, the only field that does this; same disabled/error problems as Input | [S] |
| **Table** | No `tabular-nums`; amounts not formatted and inconsistent (`60 000 003` / `16 500 001,5` / raw input `128450375.5`); 3 empty markers (`-`, `—`, "Date inconnue"); header alignment varies; cells cut with no tooltip (lot description) | [S] |
| **Badge / StatusBadge** | 75 `Badge` (22 with overridden classes) vs 14 `StatusBadge`; `Badge` has a focus ring although it isn't interactive; `text-xs` semibold below the 14 px table minimum | [S] |
| **Card** | `CardTitle` (T2, T3); padding overridden 37 times (`pt-6`, `p-4`, `p-8`…); cards nested 3 deep (SM contracting tracking: card › card › alert) with bullets **and** check icons | [S] |
| **Dialog / AlertDialog** | Surface `bg-background` (tinted) instead of `card`; radius only from `sm`; 16×16 close button; title `leading-none`; French spacing inconsistent ("Êtes-vous sûr?" vs "Confirmer la validation ?") | [S][P] |
| **Tabs** | Wrap at 375 px (L2); nested tabs (History › AO/Markets) identical to page tabs | [S] |
| **Toast** | Close button invisible until hover (`opacity-0`) and has no accessible name; `red-*` colours; `shadow-lg` while other overlays use `shadow-md` | [S] |
| **Popover / Tooltip / Dropdown** | 3 overlay shadows (`md`/`lg`), menu items in solid blue (C8) | [S] |
| **PageHeader** | Used by 1 page out of ~20 | [P] |
| **Empty states** | 6 designs: dashed box + title, icon + sentence in a table, dashed box with no title (kanban), funnel + "Aucun Résultat", box + icon (Échéancier), plain text "Aucun document." | [S] |
| **Password fields** | Eye toggle everywhere except the admin reset (decorative key icon) | [S] |
| **Auth pages** | 3 headers: logo only (login), blue icon + blue h1 (forgot / reset / change), gradient + red disc (unauthorized); card with `primary/20` border + `shadow-xl` | [S][P] |

### 3.6 Copy (in scope)

| # | Problem | Where |
| --- | --- | --- |
| K1 | "Elaboration" without its accent: 48 screens | `lib/organization.ts:23` |
| K2 | `'` and `’` mixed on the same page: 76 screens | pages + `organization.ts` |
| K3 | "..." instead of "…" in placeholders and copy: 48 screens | `placeholder=` |
| K4 | Title Case: "Appels d'Offres", "Créer un Nouvel Utilisateur", "Détails de l'Utilisateur", "Aucun Résultat", "Historique des Actions", "Budget Estimé", "Projet Associé", "Suivi des Processus", "Échéancier Prévisionnel vs. Réel"… (50 screens) | pages |
| K5 | Spacing before `?` `!` `:` inconsistent ("Êtes-vous sûr?") | `users/page.tsx:301` |
| K6 | Redundancies: "Lots (16 Lots)", page h1 repeated by the card title (E) | `dao-details.tsx`, `daos/page.tsx` |

---

## 4. Flagged, not fixed in this work (layout, navigation, behaviour, accessibility outside the visual layer)

| # | Observation | Where |
| --- | --- | --- |
| A | ~~Failed login shows the message **three times**~~: **moved into scope** at your request (keep only the inline alert) | `/login` |
| B | ST dashboard: two page titles ("Mes tâches" and "Mon Tableau de Bord"), and "Actions Requises (0)" sits under a list of 29 files awaiting action | `/dashboard` (ST) |
| C | Admin: KPI "Actions Requises **7**" vs the "Actions en attente (**6**)" table on the same screen | `/dashboard` (admin) |
| D | Red **"Dev: Étape précédente"** button visible in the DAO header (feature flag enabled locally?) | `/dao/[id]` |
| E | DAO list: the page `h1` and the card title say the same thing twice | `/daos` |
| F | A DAO with 16 lots = 16 full cards, a 7,000 px page; a compact table of lots would be easier to scan | `/dao/[id]` |
| G | "Soumettre pour Validation" is active while 4 required documents are missing | `/dao/[id]` (ST) |
| H | At 375 px the DAO and user tables show 2 columns inside a fixed-height scroll area | `/daos`, `/users` |
| I | ~~Copy~~: **moved into scope** (§3.6) | — |
| J | ~~Number format~~: **decided**, always 2 decimals (§5) | — |
| K | ~~White band~~: fixed in Phase 2 (one token line, L6) | — |
| L | `/session-expired` redirects to `/login` when signed out, so the page is never seen | auth |
| M | Icon buttons with no accessible name: bell, carousel ‹ ›, date pickers, lot actions, toast close (axe `button-name`, 16 elements) | `notifications-popover.tsx:32`, `sm-dashboard.tsx:117`, `dao/new/page.tsx:605,731` |
| N | Account menu: the trigger is a `div` (not keyboard-reachable, ARIA errors on 84 screens), and the menu leaves the page focusable behind it | `layout/account-menu.tsx:34` |
| O | Read-only Direction/Division not linked to their label; links with no text in the admin "recent activity"; tables you can't scroll by keyboard; Recharts pie without alternative text | see `inventory.md` |
| P | `/change-password` (signed in) shows no app header; `/users/reset-password` takes the auth-page layout inside the app | routes |
| Q | Overview: ST role redirected to `/unauthorized` (the link isn't in its nav, so that's expected; noted for completeness) | `/overview` |

M–O don't make `test:a11y` worse. Fixing them is quick (an `aria-label`, a `button`), but it's markup and behaviour rather than visual. Say if you want them in this work.

---

## 5. Proposed system (v2: includes your decisions)

**Decided on 8 Nov:** radii 4 / 8 / 12 · in-page cards bordered with no shadow · MAD amounts always with 2 decimals · in scope as well: `PageHeader` on every page, copy fixes (§3.6), a single login error (A).

### Type: 7 steps, Inter, line height bound to size (`fontSize` tuples in `tailwind.config.ts`)

| Token | px / line height | Use |
| --- | --- | --- |
| `text-xs` | 12 / 16 | metadata, counters, overline (`uppercase tracking-wide font-medium`). **Never** table data, errors or badges |
| `text-sm` | 14 / 20 | **default**: body, tables, fields, buttons, badges, errors |
| `text-base` | 16 / 24 | reading text, page description |
| `text-lg` | 18 / 28 | card title, dialog title |
| `text-xl` | 20 / 28 | section title (`h2`) |
| `text-2xl` | 24 / 32 | page title on mobile, KPI figure |
| `text-3xl` | 30 / 36 | page title from `md` up (`h1`, `tracking-tight`) |

Weights: 400 for text, 500 for labels/buttons/badges, 600 for titles. No 700.
Long titles: `h1` on `line-clamp-3` with the full text in `title`, and no more `truncate` on card titles (`line-clamp-2` + `min-w-0`).
**Digits**: `tabular-nums` built into `TableCell`, KPIs and the new `<Amount>` (`Intl.NumberFormat('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })` → `16 500 001,50 MAD`, right-aligned in tables, `MAD` as a muted suffix). It replaces the 26 `toLocaleString` calls. The amount fields keep raw input but get `inputMode="decimal"` and `text-right tabular-nums`.
Overline: one style only, `text-xs font-medium uppercase tracking-wide text-muted-foreground`. No more 10 px or `opacity-70`.

### Spacing: 4 px grid

Allowed steps: `0, px, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16` (0 → 64 px). Rhythm: 8 inside a component, 16 between fields (`space-y-4`), 24 between sections in a card, 32 between page sections.

### Radii: 3 + full

`--radius-sm` 4 px (badge, checkbox, chip) · `--radius-md` 8 px (button, field, select, tab) · `--radius-lg` 12 px (card, dialog, table container, alert) · `rounded-full` for avatars and dots only.

### Shadows: 3

`shadow-none` for in-page content (cards keep a 1 px border) · `shadow-sm` for raised cards (KPI, project card), **no shadow change on hover** (hover = border-strong) · `shadow-lg` for overlays (dialog, popover, dropdown, toast).

### Borders: 2

1 px everywhere (`border` for decoration, `border-strong` for field outlines at ≥3:1). 2 px only for the selected/current state (active tab, selected card). No more decorative coloured stripes.

### Colour roles (light theme; dark theme recalculated the same way)

| Role | Token(s) | HSL | Contrast |
| --- | --- | --- | --- |
| Page surface | `background` | 220 60% 99% | unchanged |
| Card surface | `surface` (= `card`) | 0 0% 100% | unchanged |
| Secondary surface | `surface-muted` (= `muted`) | 220 14% 96% | unchanged |
| Text | `foreground` | 224 71% 4% | 20.2:1 |
| Secondary text | `muted-foreground` | 220 9% **40%** (was 42%) | 6.0 on white, 5.5 on `muted`, ≥5.3 on every `-subtle` |
| Decorative border | `border` | 220 13% 91% | n/a (decorative) |
| Field border | `border-strong` (= `input`) | 220 9% **56%** (was 58%) | 3.4:1 (1.4.11) |
| Action / link / focus | `primary`, `primary-hover`, `primary-subtle`, **`primary-text`** | 221 83% 53% · 221 83% 45% · primary at 8% · 221 83% 45% | white on primary 5.2:1; **`primary-text` on subtle ≥5.6:1 even over `muted`** (plain `primary` drops to 4.23:1 there, hence the dedicated text token, fixing C7) |
| Success | `success`, `success-subtle` | 152 76% **26%** (was 28%) | 5.8 white / 5.2 on subtle |
| Warning | `warning` (fill only), `warning-text`, `warning-subtle` | 38 92% 50% · 32 95% **30%** · amber at 12% | dark text on fill 9.4, text 5.5 on subtle |
| Danger | `danger` (= `destructive`), `danger-subtle` | 0 72% **44%** (was 45%) | 6.0 white / 5.3 on subtle |

The changes are small: the hues stay the same and only lightness moves by 1 to 2 points to give contrast a margin.
- `info` becomes an alias of `primary`.
- `accent` gets back its shadcn meaning (hover surface = `muted`), which fixes the solid-blue menu items (C8).
- `chart-*` and `phase-*` are kept **for charts and dots only** (a lint rule bans them as `text-*`). The phase tracker becomes neutral, and only the current phase carries `primary` (C6).
- The unused `sidebar-*` tokens get deleted.
- `html` gets `bg-background` (L6).

**Statuses:** one `StatusBadge` (tones neutral / info / pending / success / warning / danger) and one map per domain: stage→tone, role→neutral, priority (Élevée = warning, not danger), yes/no. `stageVariantMap`, the local colour maps and the coloured counters in the overview disappear (C1–C4). KPIs become neutral: no stripe, title in `muted-foreground`, figure in `foreground`; only an alert state gets an icon + tone (C5).

### State matrix of the primitives (Phase 2, step 5)

| | default | hover | focus-visible | active | disabled | loading | error |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Button | h-10 (sm h-8, lg h-12), radius-md | `-hover` colour, **no shadow** | 2 px `ring` ring + 2 px offset | 1 step darker | `muted` bg + `muted-foreground` text, **no opacity** | spinner + label kept, `aria-busy`, width stable | — (destructive variant) |
| Input / Textarea | h-10, `border-strong`, **16 px on mobile → 14 px from `sm`** | `border` darker | ring (focus-visible) | — | `muted` bg, value in `foreground` (readable) | — | built in via `aria-invalid` (danger border + ring), no more opt-in |
| Select | same as Input; chevron in `muted-foreground` (≥3:1) | same | **focus-visible** (not `focus`) | — | same as Input | — | `aria-invalid` like Input |
| Table | `tabular-nums`, `text-sm`, numeric header and cell `text-right`, one empty marker `—` | row `muted/50` → `surface-muted` | ring on focusable rows | — | — | skeleton rows | — |
| Badge | `StatusBadge` only, `text-sm`, radius-sm, **no focus ring** | — | — | — | — | — | — |
| Card | border, no shadow; `CardTitle` 18 px, `leading-snug`, `line-clamp-2`, `min-w-0` | clickable card: `border-strong` | ring | — | — | — | — |
| Dialog | surface `card`, radius-lg everywhere, `shadow-lg`, 32×32 close button with a label, title 18 px | — | ring | — | — | confirm button `loading` | destructive action = `danger` variant |
| PageHeader | breadcrumbs, h1 24→30 px `line-clamp-3`, description 16 px, actions that wrap; back button aligned to the 1st line | — | — | — | — | skeleton | — |

Overlays (popover, select, dropdown, tooltip, toast): one shadow `shadow-lg`, one radius `radius-md`. Toast close button always visible and labelled. Empty states: a single `EmptyState` (icon in `muted-foreground`, sentence-case title, text, optional action) replaces the 6 designs.

### Lint guard (Phase 2, step 6)

ESLint rule (`eslint-plugin-tailwindcss` `no-arbitrary-value` + a local rule) banning: arbitrary `[…]` values outside a whitelist (layout: `grid-cols-[…]`, `max-h-[…vh]`, `z-[…]`, Radix `var(--radix-*)`), the raw Tailwind palette, opacity modifiers on colours, `text-chart-*` / `text-phase-*`, `shadow-*` outside the 3 tokens, and `style={{}}` except for computed dimensions (progress bars, PDF preview).

---

## 6. Before Phase 2

Answered: radii, shadows, amounts, PageHeader, copy, login error. One question left:

- **Non-visual accessibility M–O** (icon buttons with no name, account menu that keyboard users can't reach, unlabelled read-only fields): include them in this work (small markup changes, `test:a11y` improves), or keep them for a separate ticket?

→ Answered: **yes, included** (all of M, N, O).

---

## 7. Results (Phases 2 and 3)

### 7.1 Proof in numbers

Measured with the same scripts before and after (`scripts/design-audit/compare.mjs` → `out/compare.md`).

| | Before | After |
| --- | ---: | ---: |
| **`npm run test:a11y`** (axe WCAG 2.1 AA, 17 tests) | 1 passed · **15 failed** · 50 violating elements | **16 passed · 0 failed · 0 violations** (1 skipped as before) |
| Unit tests (`npm test`) | 43 files · 723 tests | 44 files · 775 tests (+ token guard, + 37 story cases under axe) |
| Problems on screen (DOM checks + axe, rule × element, 115 captures) | 199 | **67** |
| …of which high severity | 80 | **3** (see 7.4) |
| Captures that scroll sideways at 375 px | 14 | **0** |
| axe `color-contrast` on screen | 20 elements | **0** |
| Clipped accents (`glyph-clipped`) | 46 screens | **0** |

**Distinct values actually rendered** (computed styles, all captures):

| | Before | After |
| --- | ---: | ---: |
| Font sizes | 10 (incl. 10 and 13 px) | **7** = the scale (12/14/16/18/20/24/30) |
| Size/line-height pairs | 23 | 12 |
| Letter spacings | 9 | 5 |
| Text colours | 13 | 9 |
| Backgrounds | 33 | 13 |
| Border colours | 19 | 9 |
| Radii | 5 (4/8/10/12/full) | **4** = 4/8/12 + full |
| Shadows | 8 | 5 (sm, lg, the 2 focus rings, none) |
| Weights | 4 (700 on 887 elements) | 3 + 700 on 6 elements (`<strong>`), set to 600 since |

**Source** (`style-values.{before,after}.json`): font sizes 11 → 7, weights 4 → 3, colour classes 218 → 76, opacity steps 10 → 5,
shadows 8 → 4, raw palette 120 uses → **0**, colour literals 7 → 1 (the browser `theme-color` meta), arbitrary values
102 uses → 31 (all inside `components/ui` or whitelisted layout: viewport heights, Radix variables, grid templates).

Gallery: `out/review.html` — every screen at 375 / 1280 / 1440, before above after, plus the top 10 and the
inventory. **Data note**: something else was writing to the test database during the work (the seeded worst-case DAO
moved from Élaboration with 16 lots to Validation SM with 4 lots), so a few before/after pairs don't show the same data.

### 7.2 What changed

- **Tokens** (`globals.css`, `tailwind.config.ts`): 7-size scale with line heights, 3 weights, radii 4/8/12, 3 shadows
  — these **replace** Tailwind's defaults; colour roles with `-hover`, `-subtle`, `-border`, `primary-text`; `accent`
  back to a grey surface; slightly darker `muted-foreground`, `input`, `success`, `destructive`, `warning-text`;
  `html` background; `.grid > * { min-width: 0 }` (the cause of most 375 px overflows); unused `sidebar-*` deleted.
- **Primitives** (`components/ui`): Button (3 heights, real disabled state, pressed state, loading that keeps the
  colour; fixes a bug where `loading` + `disabled={false}` left the button clickable), Input/Textarea/Select (one
  `field-styles.ts`: keyboard-only focus ring, readable disabled/read-only, error built in via `aria-invalid`, 16 px
  on phones), Table (`tabular-nums`, `numeric` cells, `EMPTY_CELL`, focusable when it scrolls), Badge (tinted tones,
  14 px), StatusBadge + `RoleBadge` / `PriorityBadge` / `YesNoBadge`, Card (flat, `interactive`, wrapping title),
  Dialog/AlertDialog (one surface, `variant="destructive"` confirm), PageHeader (back button, clamp, title add-on),
  Tabs (track grows when it wraps), Toast (close always visible and labelled), Alert (dark text on tints — success
  alert text used to be **white on a pale green**), new `Amount`, `EmptyState`.
- **Pages**: PageHeader on every page (one `h1` everywhere), one stage tone everywhere, neutral KPIs and counters,
  phase tracker coloured by state only, flat project cards, 17 empty states → `EmptyState`, all MAD amounts with
  2 decimals, 365 one-off classes converted by `codemod-tokens.mjs` (report: `out/codemod-report.json`).
- **Copy** (in scope): `’` apostrophes, `…`, « Élaboration », sentence case on 155 strings, narrow no-break space
  before `?`/`!`. The CSV export column names were left unchanged (data).
- **Login**: one error message (inline alert) instead of three.
- **Accessibility M–O**: labelled bell, account menu is a real button (not modal), labelled collapse buttons and
  date pickers, labels linked to every field, focusable scroll regions, pie chart with a text alternative, 24 px
  targets for standalone links, `h1` on error pages.
- **Lint**: `npm run lint:tokens` + `src/test/architecture/design-tokens.arch.test.ts` (fails `npm test`) ban
  arbitrary values, the raw palette, colour opacity, chart/phase/amber colours as text, half steps, off-scale classes,
  colour literals and inline colours. ESLint isn't installed or configured in this repo, so the guard is a script
  with no dependencies.

### 7.3 Tests added

- **Storybook**: `button`, `input` (+ textarea), `select`, `badge`, `card`, `dialog`, `empty-state` (+ amount),
  plus states added to `table` and `page-header`. Hover, keyboard focus and pressed are real states driven by `play`
  functions. Every story passes axe in `npm test` (80 cases).
- **Playwright** `e2e/visual/key-screens.visual.spec.ts` (`npm run test:visual`): 8 screens × phone/laptop with
  `toHaveScreenshot()`, volatile data masked, plus an assertion that **no screen scrolls sideways**. 16 baselines
  recorded and re-checked (16 passed). The baselines are `*-win32.png`: record them again on the CI image
  (`npm run test:visual:update`). The "DAO page" test skips when the SM test user sees no dossier, as `test:a11y` does.
- **5-second test**: `docs/design-audit/FIVE-SECOND-TEST.md`.

### 7.4 Remaining (not fixed, on purpose or out of scope)

| | Why |
| --- | --- |
| `axe aria-hidden-focus` with a Select open | Radix behaviour while a modal select is open; disappears once it closes |
| `no-accessible-name` / `disabled-by-opacity` on a `select` (users-manage) | the hidden native `<select>` Radix adds for forms: not visible, not focusable |
| A 20 px-wide "tes" link | its text is three letters long (test data) |
| Mixed apostrophes on some pages | the direction names come from the API (« l'Oriental »): data, not UI |
| Heading sizes still mixed in the DAO role views (h3 at 16/18/20 px) | headings inside the large role-view files; next pass |
| `off-grid-spacing` 40 | almost all inside the primitives (badge 2 px, menu items 6 px), allowed there |
| Button `h-7` overrides (28 px controls) | 36 elements still pass a height through `className`; worth a lint rule on `<Button className="h-…">` |
| `AUDIT.md` and `FIVE-SECOND-TEST.md` are not tracked | the repo's `.gitignore` ignores `*.md` (except README): add them with `git add -f`, or add an exception |
| Flagged items B–H, L, P, Q (§4) | behaviour or layout, as agreed |

## Colour palette audit (2026-11-14)

Method: every `--token` pair in `globals.css` measured for WCAG contrast (text on page / card / muted / each `-subtle`
tint over each of them; fills with their foreground; field border and ring; chart and phase colours as graphics), in both
themes, plus a scan of `src/` for raw palette classes, hex/rgb/hsl literals and opacity modifiers.

Findings: the light theme was already token-driven and passes (text ≥ 4.5:1, field border 3.3:1, focus ring 5.3:1). No raw palette
classes outside the document-paper preview. The identity (ONSSA blue, navy text) is unchanged. Problems fixed:

| Problem | Evidence | Fix |
|---|---|---|
| Dark theme: white text on filled destructive / success | 3.8:1 / 3.1:1 | Fill lightened, foreground made dark (as `warning` already did): 6.7:1 / 8.7:1 |
| Dark theme: destructive / success text on `muted` | 3.7:1 / 4.1:1 | Same lightening: ≥ 4.5:1 |
| Dark theme: card identical to page | contrast 1.00 | `--card` / `--popover` one step lighter |
| `text-primary` used for links (dark: 3.7:1, light: 4.5:1 on a tint) | 8 link sites | `text-primary-text` (the token made for text) |
| Phase "Préparation" dot (amber fill) | 2.1:1 as a graphic, below 1.4.11 | `--phase-preparation` darkened to 3.4:1 |
| `<meta color-scheme="light dark">` while no dark mode is wired | native controls could render dark on a light page | `light` |
| `theme-color` navy on a light app | browser chrome mismatch | same as `--background` |
| Opacity modifiers on tokens (6) | token-lint | `bg-input` for pending steps, `bg-warning-subtle-hover` (new token), `hover:bg-card`; the glow on the page loader removed; two see-through fades marked as reviewed exceptions |

Not changed: dark mode is declared but not switched on anywhere (no `.dark` class is ever applied), so the dark tokens are
kept sound for when it is. Remaining dark gaps (raw `primary` as an icon on `muted` 2.6:1, destructive on its tint over
`muted` 4.2:1) are listed for that day. Status is never colour alone: StatusBadge/Alert/Badge all carry an icon or label.
The 12 remaining `lint:tokens` hits are spacing / arbitrary-size, not colour.
