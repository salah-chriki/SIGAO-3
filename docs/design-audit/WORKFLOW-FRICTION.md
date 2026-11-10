# Daily-work friction review (2026-11-09)

Question: where does SIGAO make people's daily work slower, riskier or more tiring than it needs to be, from
creating a DAO to contractualisation? This is not a visual redesign and not a feature wish list: every item is
about removing a step, a wait, a guess, a re-entry or a way to make a mistake in work users already do.

**Scope.** The DAO workflow up to CONTRACTING (later stages and SOR/TP payment are out of the app). The role
dashboards were reviewed and fixed separately (`DASHBOARDS.md`) and are not repeated here.

**Method.** Read every screen and action handler on the path (DAO creation, the DAO page and each role's view,
SM action panels, documents, list, notifications, project cadres, user admin) and the API rules behind them
(`DossierPolicy`, `NotificationService`). Two findings were checked live against the local stack with a read-only
script that records nothing in the workflow (`scripts/ux-audit/workflow-checks.mjs`, output in
`out/workflow-checks/`). The rest is from code; each item says which.

Effort: **S** = hours, **M** = a day or two, **L** = more, or needs a decision first.

---

## Top 12

| # | Friction | Who | Effect | Fix | Effort |
|---|---|---|---|---|---|
| 1 | **Decision dialogs close before the save ends, and a refusal wipes what was typed.** The confirm button sits inside `DialogClose`, so the dialog shuts at once. The consultation check runs *after* that and fails with a toast. For "Retourner au ST", closing also clears the comment (`handleDialogOpen(false)` → `setComments('')`). | SM, CE, SB, ST | A long return comment is lost when a document wasn't read yet. There's no spinner in the dialog, and no protection against a double click. | Move every decision onto the existing `DecisionDialog` (`components/ui/decision-dialog.tsx`). It stays open until the save settles, keeps the comment as a draft, shows errors on the field and has a typed date. **It's built and tested, but nothing uses it yet** (0 call sites outside stories). | M |
| 2 | **Clicking "Valider", "Transmettre" or "Retourner" is the only way to find out you can't.** The buttons are enabled with 0 of 5 documents read. The refusal comes as a 10-second toast after the dialog. | SM, CE, ST | Wasted round trip on every validation, plus the doubt "did it go through?" | Disable the decision buttons while the checklist isn't satisfied, with the reason right next to them ("Consultez encore 3 documents"). The checklist already computes it (`ready`). | S |
| 3 | **SB is told reading is "recommended", but the server refuses without it.** The checklist says "Recommandé" (`gated={false}`) and the buttons are enabled, but `DossierPolicy` read-gates VALIDATION_ESTIMATION_SB → READY_FOR_PUBLICATION. The SB confirms and gets a 409. *(Live: "0 sur 4 consulté. Recommandé…")* | SB | A decision that looks done fails, after the SB was told it would work. | Decide the rule once (see *Decisions needed*), then make the UI say the same as the server. | S + decision |
| 4 | **The thing being judged isn't on the decision panel.** The SB validates an *estimate* but the panel shows no amount and no lots. The CE validates a DAO without seeing its title, lots, budget, nature or mode. Both have to switch to the "Dossier" tab and back. *(Live: no amount or lot on either panel.)* | SB, CE, SM | Tab switching on every decision, and it's easy to decide without having looked. | A compact "Ce que vous validez" block above the decision: total estimate, lots with amounts, nature, mode, launch date, reference. For the SB, add the estimate vs the cadre project's budget if known. | S |
| 5 | **The list forgets its filters when you come back from a dossier.** Search, direction, stage and project are local state, while the page number is in the URL. So "back" restores page 3 of the *unfiltered* list. *(Live: search "a" + stage "Élaboration" → open a DAO → back → empty search, "Toutes les étapes".)* | All | Users who work through a filtered list re-type the filter for every dossier. | Keep the filters in the URL like the paging (`?q=&etape=&direction=&projet=`). | S |
| 6 | **The notification bell is only loaded at sign-in.** `fetchNotifications` runs only from `auth-store` (login and session restore). There's no polling, no refetch on focus and no refetch after navigation. | All | A user who keeps SIGAO open all day never sees the badge change. The workflow relies on people noticing their turn. | Refetch on window focus and every few minutes (and after each action of one's own). The API call is already there. | S |
| 7 | **Revision loops lose the conversation.** The ST sees only the *latest* SM comment (`st-dao-view.tsx:845`). When the cause was a CE remark relayed by the SM, the CE's own words aren't shown to the ST. Resubmitting has no "what I changed" field, so the SM/CE re-reads everything without knowing what moved. | ST, SM, CE | Back-and-forth rounds, and the same remarks raised twice. | On the action tab, show every open remark of this round (CE → SM → ST) with its author. Add an optional "Réponse aux remarques" comment on resubmission, shown to the next validator next to the "Nouvelle version : à lire" marks that already exist. | M |
| 8 | **Every step asks for a date with a click-only calendar.** Each decision opens a popover calendar (52 `<Calendar>` uses). Recording paper decisions after the fact (common at contracting) means clicking back month by month, once per step. | All, mostly SM | 7 steps per market × N markets, each with its own calendar. | The typed date from `DecisionDialog` (`<input type="date">`, min/max as today). Item 1 brings it at no extra cost. | S (with 1) |
| 9 | **Contracting is 7 separate confirmations per market.** Holder signature, approval, visa, notification, handover, guarantee, OS: each has its own dialog + date, and the same again for every market. | SM | The longest stretch of clicking in the app, for steps that are often recorded together after the fact. | Let the SM tick several consecutive completed steps for one market in one dialog (each with its own date, prefilled with the same one). The order rules are kept, since only the next steps in sequence can be ticked. | M |
| 10 | **After an action, the page goes quiet and gives no way forward.** The CE/SB see "Accès non requis — Votre intervention n'est pas requise" right after acting. Nothing confirms what just happened on the page, and nothing leads to the next task. | All validators | Users go back to the dashboard, scan and re-open, for each dossier in a batch. | Replace the empty card with "Vous avez validé le 09/11 ; le dossier est chez le SB", plus a "Dossier suivant dans mes tâches →" link (from the inbox rules, which the page already uses). | S |
| 11 | **A failed notification is silent.** Notifications are posted by the browser *after* the workflow update, and `addNotification` swallows every error (`notification-store.ts:41`). If the call fails or the tab closes, the next actor is never told, and no one knows. | Next actor | Dossiers wait unseen, and the inbox is the only safety net. | Create the notification on the server inside the same workflow update (the API already knows the transition). Short of that, at least report the failure to the user. | M |
| 12 | **An award can't be corrected.** Once a lot has an awardee, the only action left is "Voir l'attributaire" (`new-award-actions.tsx:434`). A wrong amount, ICE or delay can't be fixed before contractualisation. The amount field is a bare `type="number"` with no thousands separator and no comparison to the lot's estimate. | SM | A typo (an extra zero) goes straight into the market. | "Modifier" while still at AWARDING. Show the amount formatted as typed, and its gap to the lot estimate ("+12 % vs estimation"). | S–M |

---

## Full inventory

### A. Finding the work and knowing where it stands

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| A1 | List filters lost on back (top 5) | `app/daos/page.tsx:218` | Filters in the URL | S | live |
| A2 | The list shows the stage but not **who must act** or **since when**, which are the two things a list user scans for. The status strip on the DAO page has both. | `daos/page.tsx:432-446` | Add "En attente de" and "Depuis" columns (from `rulesFor` / `lastActivity`), sortable | M | code |
| A3 | No column sorting in the list (server order only) | `daos/page.tsx` | Sortable reference, stage, launch date, amount, waiting time | M | code |
| A4 | No "à moi" / "en attente longue" filter in the list (the inbox has them; the list, which is where people search, doesn't) | `daos/page.tsx:366-420` | Two chips that reuse the inbox rules | S | code |
| A5 | The "Projet" filter and the "Projet associé" field are plain selects with up to thousands of options and no search field (type-ahead matches first letters only) | `daos/page.tsx:96`, `dao/new/page.tsx:545`, `st-dao-view.tsx:877` | Searchable combobox | S | code |
| A6 | Only the title cell is a link; the rest of the row does nothing | `daos/page.tsx:141` | Whole row clickable (keep the inner links) | S | code |
| A7 | No quick way to jump to a dossier by reference (e.g. "05/2025") from anywhere; you have to go to the list and search | `components/layout/header.tsx` | Header search box → `/daos?q=` | S | code |
| A8 | "Dernière activité" counts any history event, including the ST's own **draft saves**, so a waiting clock resets without anyone acting on the dossier | `lib/task-inbox.ts:47`, `st-dao-view.tsx:317` | Ignore DAO_DRAFT_SAVED (and document-only events) when computing waiting time | S | code |
| A9 | Saving a draft writes a history entry each time: the history fills with "Brouillon du DAO enregistré" | `st-dao-view.tsx:312-320` | Don't log draft saves, or collapse them | S | code |
| A10 | Raw role acronyms where people read them: notifications "(SM)", list initiator badge "ST", SM fallback "Responsable: CE" | `notifications-popover.tsx:77`, `daos/page.tsx:158`, `sm-dao-view.tsx:1068` | `getRoleLabel()` everywhere | S | code |
| A11 | SM fallback panel has no case for VALIDATION_ESTIMATION_SB and says "Aucune action n'est requise de votre part" without saying the dossier is with the SB | `sm-dao-view.tsx:997-1023` | Reuse the status strip's owner line instead of a hand-written switch | S | code |

### B. Making a decision (dialogs, comments, dates)

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| B1 | Dialogs close before the save, and the comment is wiped (top 1) | `validation-actions.tsx:96,270,350`; `action-dialog-with-date.tsx:105`; `publication-actions.tsx`; `bidding-actions.tsx`; `st-dao-view.tsx:1066` | `DecisionDialog` | M | code |
| B2 | Gate refusal only after confirmation (top 2) | `sm-dao-view.tsx:183-211,272-304`; `ce-dao-view.tsx:104`; `st-dao-view.tsx:366-376` | Disable with reason | S | live (buttons enabled at 0/5) |
| B3 | `ActionDialogWithDate` fires `onConfirm` without awaiting it, so its `isLoading` spinner never shows inside the dialog | `action-dialog-with-date.tsx:58-62,105` | Await, keep it open (or replace with `DecisionDialog`) | S | code |
| B4 | The CE/SB comment box is on the page, not saved as a draft: a reload or an expired session loses a long remark | `ce-dao-view.tsx` (`comments` state), `sb-dao-view.tsx` | `draftId` from `DecisionDialog`, or `useFormDraft` on the box | S | code |
| B5 | CE: whatever is typed for revisions is silently attached to a **validation** too (`details: comments`), with nothing saying so | `ce-dao-view.tsx:177` | Label the box "Commentaire (joint à votre décision)" or split "remarques" from "observations" | S | code |
| B6 | "Demander des révisions" / "Émettre une réserve" are disabled until something is typed, with the reason far from the button (CE shows a hint above; SB says only "obligatoire pour une réserve" in the label) | `ce-dao-view.tsx:351`, `sb-dao-view.tsx:423` | Keep them enabled and ask for the comment in the dialog (`comment.required`) | S | code |
| B7 | Click-only calendars for every action date (top 8) | 52 `<Calendar>` uses | Typed date | S | code |
| B8 | Two dialog styles for the same kind of decision (popover calendar vs typed date, "Confirmer" vs action name, closes vs stays open) depending on role and stage | everywhere | One component | M (= B1) | code |

### C. Revision loops

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| C1 | ST sees only the latest SM remark; the CE remark that caused it isn't shown (top 7) | `st-dao-view.tsx:124,845` | Show the whole open round | M | code |
| C2 | No "réponse aux remarques" when resubmitting; the validator can't tell what changed | `st-dao-view.tsx:347`, `sm-dao-view.tsx:183` | Optional comment on resubmit, shown to the next validator | M | code |
| C3 | The SM can't fix a small mistake in an ST document during validation (replace/rename is limited to the uploader), so a typo in the CPS means returning the whole DAO and a full round | `documents-section.tsx:116` | Policy question (see *Decisions needed*) | L + decision | code |
| C4 | Old commented-out blocks (previous-comment alerts) in `validation-actions.tsx:122-186`, `publication-actions.tsx`, `bidding-actions.tsx` show the need was felt and dropped; the CE comment computed there (`recentCeComment`) is unused | those files | Remove, or bring back as C1 | S | code |

### D. Context for validators (SM, CE, SB)

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| D1 | No summary of what is being validated (top 4) | `ce-dao-view.tsx`, `sb-dao-view.tsx`, `validation-actions.tsx` | "Ce que vous validez" block | S | live |
| D2 | SB "Recommandé" vs server gate (top 3) | `sb-dao-view.tsx:444`, `SIGAO-API/Services/DossierPolicy.cs:29` | Align | S + decision | live + code |
| D3 | A "Gestion des documents → Gérer les documents" info card sits on every decision panel (SM, CE, SB), above the decision, even though the documents to read are listed right beside it | `ce-dao-view.tsx:298`, `sb-dao-view.tsx:372`, `sm-dao-view.tsx:1036` | Remove it; the checklist is the entry point | S | live |
| D4 | SM at publication: three dialogs in a fixed order (sign → publish → transmit), each with a date, and "Publier" is disabled without saying it's waiting for the DG approval document unless you read the card above | `publication-actions.tsx:523-729,581` | One "Publication" panel with the 3 steps as a checklist, the reason shown on the disabled step | M | code |
| D5 | SM at TENDERING: the only action is "Clôturer", with no record of the bid deadline, so no reminder when it passes | `bidding-actions.tsx` | Show the expected deadline from the timeline (Échéancier) next to the button; flag when it has passed | S | code |

### E. ST: creating and correcting a DAO

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| E1 | "Enregistrer en brouillon" on creation requires every mandatory field and valid lots, so a partial DAO can't be saved to the server | `dao/new/page.tsx:141` | Require only title + project for a draft; check the rest on submission | S | code |
| E2 | Two save systems on one screen: fields saved by hand ("Enregistrer le Brouillon"), documents saved at once, plus a local autosave labelled "saved" (`DraftSavedStatus`) that's only in this browser | `st-dao-view.tsx:843-844,997,1006` | Say what the local save is ("Sauvegardé sur cet appareil"), or autosave fields to the server in ELABORATION like the documents | M | code |
| E3 | Leaving the edit page with unsaved field changes gives no warning (no `beforeunload`, no route guard). The local draft brings them back, but only if the ST comes back to this page in this browser | `st-dao-view.tsx:189` | Warn on leave when `isDirty` | S | code |
| E4 | Changing the "Projet associé" overwrites priority, nature, mode and launch date without saying so. On the edit page it even resets them to defaults ("Moyenne", "Services", "AO") when the project has none | `st-dao-view.tsx:261-284`, `dao/new/page.tsx:122-135` | Fill only empty fields, or say what changed ("Priorité, nature et date reprises du projet") | S | code |
| E5 | The edit page reports missing fields with a generic toast ("Veuillez remplir tous les champs obligatoires") and a silently disabled "Soumettre". The create page has proper field errors | `st-dao-view.tsx:349-364,1012` vs `dao/new/page.tsx:96` | Same field-level errors as on creation | S | code |
| E6 | A cadre project page has no "Créer un DAO pour ce projet", and `/dao/new` can't be pre-filled from one | `projects-cadres/[id]/page.tsx`, `dao/new/page.tsx:81` | Button + `?projet=` prefill | S | code |
| E7 | Attached files aren't kept in the local draft: after a reload the text comes back, the files don't (the banner says so, but it's still re-work) | `dao/new/page.tsx:432` | Upload as soon as attached into a server draft (follows from E1) | M | code |
| E8 | A failed save shows two toasts (error, then a "Suggestion" 2 s later saying the same thing) | `dao/new/page.tsx:244-270,386-415` | One toast with "Réessayer" | S | code |
| E9 | The launch date accepts any past date without a warning | `st-dao-view.tsx:938`, `dao/new/page.tsx` | Warn (not block) when it's in the past | S | code |
| E10 | Creation request times out on the client after 60 s; if the server finishes anyway, "Réessayer" creates a **second DAO** | `stores/project-store.ts:351` | Idempotency key on `POST /projects/with-documents` | M | code |

### F. SM: award and contracting

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| F1 | Award can't be corrected; amount not checked against the estimate (top 12) | `new-award-actions.tsx:434,632` | Edit + formatted amount + gap to estimate | S–M | code |
| F2 | 7 confirmations per market (top 9) | `contracting-actions.tsx:600-700` | Tick consecutive steps at once | M | code |
| F3 | Bidders already entered on another lot are offered as suggestions (good), but nothing pre-fills from the same company on *another DAO*, so ICE and name are typed again | `new-award-actions.tsx:545` | Suggest from past awards (ICE lookup) | M | code |

### G. Notifications

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| G1 | Bell only refreshed at sign-in (top 6) | `stores/auth-store.ts:56,237,396` | Refetch on focus / interval | S | code |
| G2 | Lost notifications are silent (top 11) | `stores/notification-store.ts:35-44` | Server-side creation | M | code |
| G3 | The popover lists every notification ever received, with no limit, no "voir tout", and no sign that the dossier has already moved on (a notification for a task already done looks like one still to do) | `notifications-popover.tsx`, `NotificationService.GetByUserWithProjectAccessAsync` | Last 30, plus "Plus d'actualité" when the dossier's stage has changed since | S–M | code |
| G4 | Workflow events reach people only inside the app; there's no e-mail for "à vous d'agir" (the API sends e-mail for password reset only) | `SIGAO-API/Services/EmailService.cs` | A daily digest of one's pending tasks (optional, see *Decisions needed*) | M + decision | code |

### H. Administration

| # | Friction | Where | Fix | Effort | Seen |
|---|---|---|---|---|---|
| H1 | A user's own direction isn't added to their project access by default, so an admin has to remember it for every account. Without it, an ST can't create a DAO for their own direction (the audit ST, `dir-sg`, sees only `dir-daf` and `dir-dcfasp`) | `users/manage/page.tsx:56-59` | Pre-tick the user's own direction when creating the account | S | data + code |

---

## Quick wins (S, no decision needed)

A1, A4, A6, A8, A10, B2, B3, B6, D1, D3, E4, E5, E6, E8, G1, H1. Done together, they remove most of the
round trips a validator makes per dossier (tab switching, refused confirmations, lost filters) and the clocks that
mislead.

The single change with the most leverage is **B1 (adopt `DecisionDialog`)**: it fixes B1, B3, B4, B7 and B8 at once,
and it's already written and tested.

## Decisions needed

1. **SB and the documents (D2).** Should the SB's decision require reading the pieces? Today the server says yes and
   the screen says no. Either remove the read gate from `DossierPolicy` for VALIDATION_ESTIMATION_SB, or set
   `gated` to true on the SB checklist.
2. **SM fixing ST documents (C3).** May the SM replace an ST piece during VALIDATION_SM (logged, with the ST
   notified), or must every change go back to the ST?
3. **E-mail digest (G4).** Is e-mail an accepted channel for workflow reminders?

## Not covered

- Real usage data (time per task, error rates): none is collected. The task scripts in `docs/ux-research/` are the
  way to measure before/after on the top items.
- Mobile use of decision screens: the earlier visual audit checked layouts; this review didn't re-test them.
- Items marked "code" weren't reproduced live. The ones that would change data (B1's lost comment, E10's duplicate)
  were read from the code on purpose, not triggered.

## Status (2026-11-09, first batch)

Done, with unit tests updated (behaviour tests rewritten for the new dialogs; the API payloads they pin are unchanged)
and checked live with `scripts/ux-audit/workflow-checks.mjs`:

- **B1, B3, B4, B7, B8**: `ActionDialogWithDate` is now built on `DecisionDialog` (typed date, stays open until saved,
  keeps what was typed when the save fails). SM validation, publication, bidding, "appel d'offres infructueux", ST
  submission and market signature moved onto it; their handlers report whether the decision was recorded.
  Return / revision / reservation / rejection comments are entered in the dialog, required there, and kept as drafts.
  Not moved yet: the award form, "lot infructueux", "passer à la contractualisation" and the OS dialog (they already
  stay open while saving), and the creation page's submit dialog.
- **B2, B6, D1, D3**: CE and SM decision buttons wait for the documents with the reason beside them; ST "Soumettre"
  says which field or piece is missing. "Ce que vous validez" (estimate, lots, reference, nature, mode, launch) on the
  SM, CE and SB panels; the "Gestion des documents" card and the page comment boxes are gone from those panels.
- **A1, A6, A10**: list filters in the URL (`?q=&direction=&etape=&projet=`), rows clickable, role names spelled out in
  sentences and as tooltips.
- **A8**: draft saves no longer restart the waiting clock.
- **E4, E5, E6, E8**: choosing a project only takes the values it has and says which fields changed (the creation page
  also no longer reads the project's launch date as UTC); "Créer un DAO pour ce projet" on a project page
  (`/dao/new?projet=`); one failure toast instead of two.
- **G1**: the bell refreshes on focus and every 2 minutes while the tab is visible.
- **H1**: a new account gets its own direction's project access pre-ticked.
- Found on the way: "Déclarer l'appel d'offres infructueux" said the dossier returns to Élaboration while it is
  closed, and a failed save raised no message. Both fixed.

- **D2 (decided 2026-11-09: reading is required)**: the SB screen now follows the server rule. The 4 pieces are
  "Requis", "Valider l’estimation" and "Émettre une réserve" wait until they are read, with the reason beside them;
  the checklist says "Requis avant de valider l’estimation ou d’émettre une réserve". No API change.

- **List (second batch, 2026-11-09)**: A2 "En attente de" column (role waited on, "Vous", and since when, with
  long waits flagged), joined from the dashboards' slim list, so no API change; A4 as an "À traiter par moi (N)"
  link to the inbox, which already has those filters; A5 searchable project picker (list filter, DAO creation and
  edit); A7 header search (wide screens) opening `/daos?q=`. Checked live, except as noted below.
- **F1 (award correction)**: "Corriger" on an awarded lot until contractualisation updates the same bid (no new
  one) and logs `LOT_AWARD_UPDATED` with what changed. The amount shows as it will be recorded, with its gap to the
  lot's estimate (flagged from ±20 %). A failed save now says so and keeps the form. On the way: a recorded delay
  written "90 jours" was read as months, and a recorded ICE that predates the 15-digit rule blocked the correction.
  Both fixed. Unit-tested only: the local data has no dossier at the award stage.
- **A3 (sorting) not done**: the list's order is fixed by the paged API contract (`perf/contract/README.md`, newest
  first). It needs an optional `sort` parameter on `/projects/summary`.

Still open: A3 (needs the API), C1–C3, D4, D5, E1–E3, E7, E9, E10, F2, F3, G2–G4.
