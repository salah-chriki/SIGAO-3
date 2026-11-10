# Role dashboards — UI/UX review (2026-11-09)

Scope: `/dashboard` for every role (Admin/Consultant, ST, SM, CE, SB, SOR, TP; FunctionalAdmin redirects to `/users`).
Method: code read of `src/app/dashboard/**`, `task-inbox`, `project-card`, admin KPI/charts/activity, plus the
2026-11-08 "after" captures (admin, SM, ST). CE, SB, SOR, TP were reviewed from code only (no capture exists).
Workflow ends at contractualisation (post-CONTRACTING stages and SOR/TP payment are out of scope).

Every page is `RoleHome` (h1 "Mes tâches" + task inbox) followed by the role's older dashboard. Most problems come
from that stacking: the old dashboard was never reworked once the inbox landed on top of it.

## Top issues

1. **SM's inbox misses most of SM's work.** `rulesFor` has no rule for TENDERING or AWARDING and only ST/SB rules
   for CONTRACTING, so opening bids, awarding and contract preparation never appear in "Dossiers en attente de votre
   action". SM, the busiest role, sees 2 tasks. — `lib/task-inbox.ts:68-120`
2. **SM kanban has no "Validation estimation SB" column.** Dossiers in that stage (4 in the audit DB) are invisible on
   the SM board. — `sm-dashboard.tsx:23-34`
3. **ST dashboard contradicts its own inbox.** "Actions requises (0)" uses the legacy `p.contract.signedByST`, the
   inbox uses per-market contracts, so the inbox shows "Signer le(s) contrat(s)" while the section below says nothing
   is required. — `st-dashboard.tsx:31` vs `task-inbox.ts:105`
4. **A failed load reads as "nothing to do".** `DashboardProjectsProvider` turns an error into `{projects: [],
   loaded: true}`; every role then shows "Aucune action requise". Same for admin (`dashboard.tsx:56` logs and shows
   zeros). — `hooks/use-dashboard-projects.tsx:29`
5. **Empty states flash before data.** CE, SB, SOR, TP don't wait for `loaded`; ST and SM wait only for hydration.
   Users briefly see "Il n’y a aucun projet…" then cards. — `ce-dashboard.tsx:16`, `sb-dashboard.tsx:18`,
   `sor-dashboard.tsx:16`, `tp-dashboard.tsx:16`, `st-dashboard.tsx:77`, `sm-dashboard.tsx:101`
6. **Every role sees its work twice.** CE, SB, SOR, TP dashboards are the inbox again as cards, plus an Alert
   repeating the count. ST's "Mes brouillons (26)" repeats the inbox's 26 draft rows. Result: the ST page is
   6,100 px tall at 1440 px.
7. **SOR and TP are promised work that never comes.** Their pages say "Examinez et validez les dossiers de paiement",
   but payment is out of the app. They should say plainly that nothing in the app's workflow needs them, and what
   they can still consult. — `sor-dashboard.tsx:25`, `tp-dashboard.tsx:24`
8. **SM kanban still shows out-of-scope columns** (Exécution & réception, Paiement, Clôturés) — 3 of 10 permanently
   empty columns to scroll past. — `sm-dashboard.tsx:31-33`
9. **Admin "En attente depuis" is always "—".** The pending-action list carries no history, so the supervision
   inbox can't show or sort by age — the one column a supervisor needs. — `role-home.tsx:37`, `task-inbox.ts:168`
10. **Admin figures disagree and mislabel.** KPI "Actions requises 11" vs inbox "(10)" (different rules,
    `dashboard-kpis.tsx:50`); "Budget total engagé" sums *estimated* budgets (`:79`); the direction filter applies to
    KPIs/charts but not to the inbox above it or the activity below.

## Full inventory

### Shared (all roles)
| # | Problem | Where |
|---|---|---|
| S1 | h1 "Mes tâches" while nav and logo say "Tableau de bord"; the page is both | `role-home.tsx:64`, `header.tsx:20` |
| S2 | Greeting twice: "Bonjour, X." in PageHeader and again in the role section ("Bonjour, X" ST; "Bienvenue, X" admin) | `st-dashboard.tsx:87`, `dashboard.tsx:80` |
| S3 | Second page-level title under the inbox (h2 text-xl), same weight as the inbox h2 — two competing pages | all role components |
| S4 | "Aujourd’hui / depuis le 08/11/2026" on one row reads as a contradiction; "since" is the last history event, not when the task arrived, so any comment resets the clock | `task-inbox.tsx:146-157`, `task-inbox.ts:47` |
| S5 | Role names shown as bare acronyms (ST, SB, CE…) in "En attente de" and "Action requise de: SM"; `ROLE_LABELS` maps them to themselves | `role-labels.ts:7-12`, `project-card.tsx:127` |
| S6 | ProjectCard "Action requise de" uses its own rules, different from `rulesFor` (e.g. CONTRACTING falls back to SM; RECEPTION/LIQUIDATION still handled) | `project-card.tsx:35-75` |
| S7 | ProjectCard title is `project.name`, inbox shows `dao.title || name` — the same dossier has two names on one page; E2E items show only a number | `project-card.tsx:92`, `task-inbox.ts:173` |
| S8 | "Action requise de:" — missing space before colon (French typography), inconsistent with "Initié par :" | `project-card.tsx:127` |
| S9 | Inbox "Action à faire" column wraps to 2–3 lines while the title column takes ~60 % width | `task-inbox.tsx:98` (`min-w-56` only on dossier) |
| S10 | Filter label "En attente depuis 7 jours ou plus" is long for a chip; "Attente ≥ 7 j" with a tooltip fits | `task-inbox.tsx:40` |
| S11 | No direct action from the inbox (row → dossier page → find the tab/button); a "Ouvrir à l’étape" deep link would save a step | `task-inbox.tsx:100` |
| S12 | Unknown role falls through to an unstyled `<div>` with no logout link | `page.tsx:52` |

### Admin / Consultant
| # | Problem | Where |
|---|---|---|
| A1 | Age column always "—" (top 9) | `role-home.tsx:37` |
| A2 | KPI vs inbox count mismatch; KPI counts all CONTRACTING regardless of who must act | `dashboard-kpis.tsx:50-60` |
| A3 | "Budget total engagé" is the sum of estimates, not commitments | `dashboard-kpis.tsx:79` |
| A4 | "Appels d’Offres en cours 37 / 0 projets clôturés" — no closing stage exists in scope, so this KPI equals the total | `dashboard-kpis.tsx:86-90` |
| A5 | Direction filter scopes KPIs and charts only; inbox and activity ignore it | `dashboard.tsx:66-115` |
| A6 | Bar chart X axis shows raw enums (`VALIDATION_CE`, `ELABORATION`), rotated and clipped; stages unordered (insertion order, not lifecycle) | `projects-by-stage-chart.tsx:20,34` |
| A7 | Pie by direction: no legend, labels unreadable, one colour visible; a sorted horizontal bar would read better. Title "Projets par Direction" capital D | `projects-by-direction-chart.tsx:35,50` |
| A8 | Bar chart has no screen-reader fallback (pie does) | `projects-by-stage-chart.tsx:31` |
| A9 | Activity text is raw: "a dao_sent_to_ce référence: 02/2026", "a passage à la contractualisation", whole sentences lower-cased; link text "le dossier" when name missing | `recent-activity.tsx:32-42` |
| A10 | Activity shows only 5 events with no "Voir tout" link | `recent-activity.tsx:19` |
| A11 | `history.sort` mutates the store array in place | `recent-activity.tsx:19` |
| A12 | Whole section replaced by 4 KPI skeletons while loading (charts/activity jump in later) | `dashboard.tsx:72` |
| A13 | Unused `user` dep in memo; KPI titles Title Case "Appels d’Offres totaux" | `dashboard.tsx:69`, `dashboard-kpis.tsx:72,86` |

### ST
| # | Problem | Where |
|---|---|---|
| T1 | "Actions requises (0)" contradicts inbox (top 3) | `st-dashboard.tsx:31` |
| T2 | Brouillons section duplicates inbox drafts; 26 tall cards, no paging/search | `st-dashboard.tsx:124-148` |
| T3 | Rules for EXECUTION/RECEPTION/LIQUIDATION still in "Actions requises" (out of scope) | `st-dashboard.tsx:33-57` |
| T4 | "Créer un DAO" sits below the inbox, ~1,500 px down; it's ST's main start action and belongs in the PageHeader | `st-dashboard.tsx:90` |
| T5 | "Créer un DAO" silently absent when `projectAccesses` is empty — no hint why | `st-dashboard.tsx:90` |
| T6 | Header row is `flex justify-between` without wrap — button squeezes the text at narrow widths | `st-dashboard.tsx:83` |
| T7 | 32 px section icons + h3 + Card + CardTitle + CardDescription: four heading levels per section, each saying the same thing | `st-dashboard.tsx:100-109` |
| T8 | "Mes projets en suivi" hides finished/contracted ones with no way to see them; empty-state copy is long | `st-dashboard.tsx:72,171` |

### SM
| # | Problem | Where |
|---|---|---|
| M1 | Inbox misses tendering/awarding/contracting (top 1) | `task-inbox.ts` |
| M2 | Missing SB-estimation column (top 2) | `sm-dashboard.tsx:23` |
| M3 | Out-of-scope columns (top 8) | `sm-dashboard.tsx:31-33` |
| M4 | Title lists all 10 direction abbreviations — long and noisy | `sm-dashboard.tsx:112` |
| M5 | Second search box (kanban) right under the inbox search, different style and placeholder, no label | `sm-dashboard.tsx:130-155` |
| M6 | Prev/next buttons hidden below md; on touch the board is drag-only with 3 px fade as the only hint | `sm-dashboard.tsx:117,193` |
| M7 | Nested scroll: horizontal drag carousel + fixed 576 px vertical ScrollArea per column; scroll wheel over a column scrolls the column, not the page | `sm-dashboard.tsx:158,178` |
| M8 | Inline `<style>` injected once per column (10×) with a global `[data-radix-scroll-area-viewport] > div … !important` that hits every ScrollArea in the app | `sm-dashboard.tsx:171-177` |
| M9 | Full ProjectCards in 320 px columns: ~330 px per card, 1½ cards visible per column; a compact kanban card (ref, title, age, who acts) would fit 4–5 | `sm-dashboard.tsx:181` |
| M10 | Column counters don't flag work waiting on SM; no "à moi" filter on the board | `sm-dashboard.tsx:166` |
| M11 | Clear-search `<button>` has no `type`, hand-written SVG instead of lucide `X`; Input gets a 300-char class list duplicating the component's own | `sm-dashboard.tsx:134,140-151` |
| M12 | Commented-out `SmDelayAlert` left in | `sm-dashboard.tsx:107` |

### CE
| # | Problem | Where |
|---|---|---|
| C1 | Page is the inbox again as cards + Alert repeating the count | `ce-dashboard.tsx` |
| C2 | "Vous avez 1 appels d’offres" — no plural handling (SB/SOR/TP use "(s)") | `ce-dashboard.tsx:37` |
| C3 | "Les appels d’Offres pour Évaluation" — Title Case | `ce-dashboard.tsx:29` |
| C4 | "pour votre direction" — CE sees all directions, no direction shown or filtered | `ce-dashboard.tsx:24` |
| C5 | No history of what CE already validated/returned (useful for follow-up) | — |

### SB
| # | Problem | Where |
|---|---|---|
| B1 | Both sections duplicate inbox rows | `sb-dashboard.tsx` |
| B2 | Card shows the DAO estimate; for budget engagement SB needs the awarded market amount and holder, which the card doesn't show | `project-card.tsx:102` |
| B3 | One card per project even when several markets await engagement; count says "marché(s)" but counts projects | `sb-dashboard.tsx:74` |

### SOR / TP
| # | Problem | Where |
|---|---|---|
| P1 | Copy promises payment review that is out of scope (top 7) | `sor-dashboard.tsx:25`, `tp-dashboard.tsx:24` |
| P2 | Inbox says "Aucun dossier n’attend votre action pour le moment" — implies work may come | `role-home.tsx:27` |
| P3 | "Dossiers en attente d’Examen" capital E; TP alert has a one-off `bg-primary-subtle` | `sor-dashboard.tsx:35`, `tp-dashboard.tsx:31` |

## Suggested direction

- One page per role: PageHeader (title "Tableau de bord", role-specific primary action) → inbox → one
  role-specific view that adds something the inbox doesn't (ST: my dossiers by stage; SM: the board; SB: amounts to
  engage; Admin: age-sorted supervision + charts). Remove the card grids that repeat the inbox.
- Single source of truth: drive "Actions requises", ProjectCard "Action requise de" and admin KPIs from `rulesFor`;
  add SM rules for TENDERING/AWARDING/CONTRACTING; drop post-CONTRACTING rules and columns.
- Loading/error: show skeletons until `loaded`, and an error state with "Réessayer" instead of empty lists.
- SOR/TP: an explicit "Aucune étape du circuit ne vous est assignée dans l’application" page with links to
  consultation.

## Status (2026-11-09)

Everything above is fixed except the SOR/TP items (P1–P3) and their payment rules, left as they were on request.
B2's holder name is not shown (the slim list doesn't carry it); the awarded amount is. Captures and axe:
`docs/design-audit/out/dashboards-after/` (script `scripts/design-audit/dashboards.mjs`).
API: slim lists carry the later contract steps, market reference and awarded amount; the pending-action list carries
reference, revisions, latest event and SB verdict and now includes READY_FOR_PUBLICATION, TENDERING, AWARDING and
returned DAOs; recent history fills ProjectName for Admin too.

### Split (2026-11-09, follow-up)
The SM board moved to "Appels d’offres" as the "Par étape" view (`/daos?vue=etapes`, SM only). The Admin/Consultant
overview (figures, charts, activity) is now `/reports` ("Vue d’ensemble"); the milestone report moved to
`/reports/delais`, with a sub-nav between the two. Both home pages keep their inbox and link to the moved view.
