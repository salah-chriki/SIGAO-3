# Item 2: "Documents à consulter" (2026-11-08)

File: `src/app/dao/[id]/components/consultation-checklist.tsx` (shown to the SM at VALIDATION_SM, the CE at VALIDATION_CE,
and the SB at VALIDATION_ESTIMATION_SB).

## What changed
- **Each row:**
  - its status: **Requis** (or **Recommandé** for the SB, whose view does not enforce it) plus **Lu** or **Non lu**;
  - **Aperçu** as the main button (filled while not read, outlined once read);
  - **Télécharger** as a secondary icon button.
- **Aperçu opens the existing "Documents du DAO" preview dialog**, unchanged (the PDF preview work was dropped):
  - a loading state ("Préparation de l’aperçu…");
  - an error state ("L’aperçu n’a pas pu être affiché…") with Télécharger;
  - for formats it can't show (.doc, .xls), "Aperçu impossible pour le format…" with Télécharger.
- **Dialog keyboard behaviour:** focus stays inside the dialog (Radix), Esc closes it, and focus goes back to the
  row's Aperçu button.
- **When a document counts as read:** after its first page is drawn in the preview (the dialog's existing rule), or
  after a download. Same counting and same gate as before.
- **Documents without a stored file** (legacy link-only rows): Aperçu is disabled, and Télécharger uses the link.
- **Long file names wrap** instead of being cut, so they stay readable on a phone.

## Checks
- **Unit tests:** `consultation-checklist.test.tsx` has 12 tests (6 new: row status and action order, preview →
  read once drawn → Esc → focus back, failed preview, .doc fallback, link-only row, SB "Recommandé").
  All 780 unit tests pass. Typecheck and design-token lint are clean.
- **Browser** (Chromium and WebKit, 1280 px and 375 px, SM, CE and SB on seeded DAOs; read POSTs intercepted so no
  record was added):
  - axe serious/critical: **0** on `main` and **0** on the dialog;
  - focus stays inside the dialog for 10 Tabs;
  - Esc closes the dialog and focus returns to the row;
  - no sideways scroll.
  - Screenshots: `ux-audit/screens/consultation/`.

## Snapshot changes (6 updated), per role, with the reason
Same reason for all six: the checklist rows changed, nothing else in the views. The raw diff is in
`snapshot-changes-item2.txt`.

| Snapshot | Role / stage | Change |
|---|---|---|
| role-views › CE view › Actions tab at VALIDATION_CE | CE | each row: `· À consulter` and `[Consulter : X]` → `Requis Non lu`, `[Aperçu : X]`, `[Télécharger : X]` |
| role-views › CE view › not affected by the viewer’s role field | CE (rendered for an ST user) | same |
| role-views › SB view › Actions tab at VALIDATION_ESTIMATION_SB | SB | same, with `Recommandé Non lu` (the SB view doesn’t enforce the reads) |
| sm-view › at VALIDATION_SM | SM | same as CE |
| sm-view › an untreated CE revision shows the corrections alert | SM | same as CE |
| role-views-paths › CE revision still untreated… | SM, ST, CE, SB paths | same rows wherever the checklist appears |

The ST, SOR and TP snapshots are unchanged: the checklist isn't shown to those roles.
