# SIGAO — Filter gap analysis

Date: 2026-11-09. Scope: the workflow up to contractualisation (EXECUTION → CLOSED and SOR/TP payment are out of
scope, so no filter is proposed for them). Every recommendation names the field it uses and where that field lives
today, so the cost is visible: **"in row"** = already in the list's DTO, **"projection"** = in the DB, needs adding to
the list's projection, **"derived"** = computed from rules that already exist.

## 0. Status (2026-11-09)

P1 is implemented (not committed):

- `/daos`: phases in the « Étape » select (`etape=PHASE_PREPARATION|PHASE_PASSATION`), « En attente de »
  (`attente=ST|SM|CE|SB`), « Situation » (`situation=late|correction`), and behind « Plus de filtres »: année de
  lancement, nature, mode de passation, priorité (`annee`, `nature`, `mode`, `priorite`). Server rules in
  `SIGAO-API/Utilities/DaoFollowUp.cs` (role rules mirror `src/lib/task-inbox.ts`; change both together).
- `/users`: « Statut du compte » (`statut=active|inactive|locked|password|never`, `Utilities/AccountStatus.cs`) and
  a state badge under the name when the account isn't plainly active.
- Supervision queue (Admin/Consultant `TaskInbox` with `showWaitingFor`): « En attente de » and « Direction ».
- Tests: `tests/Sigao.Api.Tests/Projects/FollowUpFilterTests.cs`, the three web unit test files, and
  `e2e/scenarios/list-filters.spec.ts`.

## 0b. Audit pass 2026-11-14

Fixed / added (not committed):

- **Audit journal (`/admin/journal`)**: filters were plain `useState` and a hand-made card. Now `useUrlFilters` +
  `FilterBar` (`domaine`, `operation`, `q`, `du`, `au`), `useUrlPaging` (a filter change no longer fetches once with the
  old page number, then again), result count, « Réinitialiser », and the filtered-empty vs. empty distinction (`NoResults`).
- **`/projects-cadres`**: nature, mode de passation, « Inscrit au PPM » (`ppm=yes|no`) and année de lancement (`annee`).
  Server rules in `ProjectMasterService.GetPageAsync`; test `ProjectMasters_nature_mode_ppm_and_launch_year_…`.
- **`/reports/delais`**: search (title / reference), division, année de lancement; the « Appel d'offres » select is now
  searchable (it listed every AO as a plain `Select`); direction → division → AO cascade without dead combinations.
- **`/alertes`**: « À faire par » and « Direction » stayed hidden when a link had them on and fewer than two options
  remained, so an active filter could not be seen or cleared on its own; they are shown while on.
- **Supervision board (SM « Par étape »)**: « Direction » select and a « Réinitialiser » on the count line.
- **Dossier › Historique**: « Toutes les personnes » select (shown when several people acted); « Effacer les filtres »
  also clears it.
- Test fix: `projects-cadres-page.paging.test.tsx` counted rows by text that the identifier's `<wbr>` split.

Still open from §3: P2 #8 (search by market reference / attributaire), #9 budget band, #10 « sans activité depuis »,
#14 contract-step filter; P3 #15 notifications (« Non lues »), #17 documents by category. The stage board and the
dossier history keep their filters in component state (no URL): they are panels inside a page, not lists.

## 1. What exists today

| Screen | Filters | Search covers | Sort |
|---|---|---|---|
| `/daos` (all roles) | direction, division, étape, projet cadre (incl. « sans projet ») | DAO title, DAO reference, initiator name, PM title, direction/division abbr. | fixed: newest first |
| `/projects-cadres` | direction, division, priorité | PM title, identifier, description | fixed |
| `/users` (Admin) | rôle, direction, division | name, email… | fixed |
| `/reports/delais` | direction, AO, statut du jalon | — | fixed |
| Task inbox (role dashboards, Admin/Consultant supervision) | Tout / Corrections / Attente longue / Brouillons | reference, title… | corrections first, then longest wait |
| SM stage board | « Seulement les miens » | reference, title, name, direction | per column |
| Notifications popover | none | none | newest first |
| Dossier › history log | split AO / marché only | none | chronological |
| Dossier › documents | none | none | — |

Unused API capability: `GET /api/documents` (`DocumentSearchRequest`: category, uploader, date range, sort) has no
caller in the web app.

## 2. Fields that exist but cannot be filtered on

| Entity | Field | Business meaning | Shown in a list? |
|---|---|---|---|
| Dao | `Priority`, `Nature`, `PassationMode` | Faible/Moyenne/Élevée; Fournitures/Services/Travaux; AO/BC | no (only on PM list) |
| Dao | `ExpectedLaunchDate` | planned launch | **yes** (/daos column) |
| Lot | `EstimatedBudget` (sum) | estimated amount of the AO | **yes** (/daos « Budget ») |
| Revision (Dao) | `Treated`, `From` | dossier sent back for correction, by SM/CE/SB | no |
| Base | `UpdatedAt` | last change | in row, not shown |
| Market | `Reference`, `Stage`, `Contract.*` flags | the market and its contractualisation step | no |
| Bid / Lot | `CompanyName`, `AwardedBidId` | the attributaire | no |
| ProjectMaster | `Nature`, `PassationMode`, `IsPpm`, `ExpectedLaunchDate`, `Projects.Count` | PPM planning | yes, columns, not filters |
| ProjectMaster | `Identifier` | PM code | not searchable from /daos |
| User | `IsActive`, `LockedUntil`, `ForcePasswordChange`, `LastLoginAt` | account state | no |
| Notification | `IsRead`, `ProjectId` | unread, by dossier | badge only |
| ProjectHistory | `Action`, `Stage`, `UserId`, `ActionDate` | audit trail | yes, unfiltered |
| Document | `Category`, `UploadedBy`, `CreatedAt`, `FileVersion` | document type, author | yes, unfiltered |

## 3. Recommendations, by priority

### P1 — high value, data already available

1. **/daos — « En attente de » (role) + « À moi d'agir » toggle.** *Derived* (`rulesFor` / `rolesWaitedOn` in
   `src/lib/task-inbox.ts`; server side, stage → role is a fixed map except CONTRACTING). The list is the one place
   every role searches, but nothing in it says whose turn it is; the inbox does, the list doesn't. Highest value for
   SM (most stages) and for Admin/Consultant supervision.
2. **/daos — « Phase » (or multi-select étape).** *In row* (`DaoStage`). Single-stage select forces 3 trips to see
   « en validation » (SM + CE + SB). Groups: Préparation (ELABORATION → VALIDATION_ESTIMATION_SB), Passation
   (READY_FOR_PUBLICATION → AWARDING), Contractualisation. Matches the stage-board columns and the delay report.
3. **/daos — « Lancement en retard » and launch-date period.** *In row* (`DaoExpectedLaunchDate`). Retard = planned
   launch < today and stage before TENDERING. Period = year / quarter (programming is annual). Delay is the reason
   `/reports/delais` exists; today the list can't answer « which AOs should already be out? ».
4. **/daos — « Retourné pour correction » (untreated revision).** *Projection* (exists-subquery on `Revisions`
   where `Treated = false`; the pending-actions query already does the same join). Useful to SM/CE/SB (« what did I
   send back and is it still pending? ») — the ST inbox has it, the list doesn't.
5. **/daos — Nature, mode de passation, priorité.** *Projection* (three `Dao` string columns into
   `ProjectSummaryRow`). The core procurement dimensions; the option lists already exist in
   `projects-cadres/page.tsx` (`natures`, `passationModes`, `priorities`).
6. **Supervision queue (Admin/Consultant) — « En attente de » role and direction.** *In memory*
   (`InboxTask.waitingFor`, `directionId`). The queue mixes every role's tasks; a supervisor chasing the CE or one
   direction has to read the whole list.
7. **/users — Statut du compte: actif / désactivé / verrouillé / mot de passe à changer / jamais connecté.**
   *Projection* (`IsActive`, `LockedUntil > now`, `ForcePasswordChange`, `LastLoginAt is null`). Admin security
   work (unlocking, clean-up of departed staff) is impossible to target today.

### P2 — clear value, moderate cost

8. **/daos — search extended to market reference, attributaire (company) and PM identifier.** *Projection*
   (`Market.Reference`, `Bid.CompanyName` via `Lot.AwardedBidId`, `ProjectMaster.Identifier`). « Which AO did
   company X win? » and « find market n° … » are routine questions that have no answer in the UI today. Use the
   shared rule (`SearchText.cs` = `search-text.ts`).
9. **/daos — budget band.** *In row* (sum of `LotBudgets`). Bands rather than a free range (e.g. < 200 k,
   200 k – 1 M, 1 M – 5 M, > 5 M MAD; align the bounds with the thresholds the business applies, to be confirmed
   with the user).
10. **/daos — « Sans activité depuis > N jours ».** *Projection* (latest `ProjectHistory` date; `LONG_WAIT_DAYS = 7`
    is already the inbox's rule). Same meaning as « Attente longue » in the inbox, available on the full list.
11. **/daos — sort** by launch date, budget, last activity (not a filter, but the main retrieval gap after filters:
    the order is fixed newest-first).
12. **/projects-cadres — Nature, mode de passation, PPM (oui/non), « Sans AO lancé ».** *In DTO* except the last
    (`Projects.Count == 0`, projection). The four columns are displayed but not filterable; « PM planned but no AO
    started » is the PPM follow-up question.
13. **/reports/delais — division, phase, période de lancement.** *In memory* (the page already loads full
    projects). Today a direction-level report can't be narrowed to a division, and the year isn't selectable.
14. **Contractualisation — filter markets by contract step** (signature ST / approbation / visa / OS notifié).
    *Derived* (`smContractingStep` in `task-inbox.ts`). Only matters once several markets per DAO are common; start as
    a filter on the stage board's Contractualisation column.

### P3 — useful, lower frequency

15. **Notifications — « Non lues seulement » and a full list page with dossier filter.** *In DTO* (`IsRead`,
    `ProjectId`).
16. **Dossier › history — filter by étape, acteur, type d'action (validations / rejets / documents).** *In DTO*.
    Worth it only once histories get long (contracting with several markets).
17. **Dossier › documents — filter by catégorie** (CPS, RC, Avis, Marché, OS…). *In DTO*. Then, optionally, a
    cross-dossier document search for Admin using the existing `GET /api/documents` endpoint.
18. **/daos — « Mes dossiers » (initiateur = moi)** for ST. *In row* (`InitiatorId`). Low unless several STs share a
    division; search by name already covers it partially.

## 4. Deliberately not recommended

- Filters on EXECUTION / RECEPTION / LIQUIDATION / CLOSED, payment status, SOR/TP — out of the app's scope.
- `IsPublished`, `CommissionTransmission`, `DaoSigned` as filters — they are implied by the stage.
- Free-text date pickers on every list — a period select (year / quarter) covers the actual questions.
- Filters that would show values absent from the user's scope — keep the facet rule `/daos` already uses (only
  values present in the user's rows, plus the current selection).

## 5. Implementation notes

- All `/daos` filters are applied in memory in `ProjectService.MatchesSummaryQuery` after
  `GetSummaryRowsAsync`: new predicates are one line each; « projection » items need the field added to the
  `ProjectSummaryRow` projection in `ProjectRepository` and to `ProjectSummaryQuery` / facets.
- Keep new filters in the URL via `useUrlFilters` (French param names: `phase`, `attente`, `nature`, `mode`,
  `priorite`, `retard`, `periode`), and extend `e2e/scenarios/list-filters.spec.ts`.
- A server-side « En attente de » should reuse one stage → role table shared with `task-inbox.ts` (same pattern as
  `SearchText.cs` / `search-text.ts`) so the list, inbox and admin queue keep agreeing.
