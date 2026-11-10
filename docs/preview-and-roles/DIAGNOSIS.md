# PDF preview diagnosis and role × phase table (step 1 of 2, for confirmation)

Date: 2026-11-08. Stack: API `SIGAO-API` on :5010 against `SIGAO_DB_RUN`; web `SIGAO-3` dev server on :3000; pdfjs-dist 4.10.38;
Playwright 1.60 with Chromium 1223, Firefox 1522, WebKit 2287. Nothing is committed.

Raw evidence (gitignored):
- `test-results/pdf-preview/diagnosis-{chromium,firefox,webkit}.json` per fixture: raw `/download` status and headers, byte count, console, page errors, failed requests, network log and the final dialog state.
- Fixtures: `e2e/fixtures/pdf/` (built by `scripts/pdf-fixtures/generate.mjs`), seeded on DAO `ec38aabb-ae7e-4e9f-9ae1-9cc32ddf04d1` ("PDF preview fixtures …", ST scope, dir-daf).
- Spec: `e2e/pdf-preview/diagnose.spec.ts`, config `playwright.pdf.config.ts`.

---

## 1. PDF preview

### 1.1 Results (ST opens "Aperçu" on each file)

"drawn" = the first canvas holds non-white pixels (checked by reading its pixels).

| Fixture | Chromium | WebKit | Firefox (Playwright build) |
|---|---|---|---|
| normal.pdf (2 p.) | drawn, 0.4 s | drawn, 0.8 s | **error**: `/download` arrives as 204, 0 bytes |
| scanned.pdf (image only) | drawn, 0.7 s | drawn, 1.0 s | **error** (same) |
| pdfa-1b.pdf | drawn, 0.4 s | drawn, 0.8 s | **error** (same) |
| many-pages-500.pdf | drawn, 0.4 s (500 placeholders, pages drawn on scroll) | drawn, 1.2 s | **error** (same) |
| large-60mb.pdf (60.75 MB) | drawn, 1.4 s | drawn, 1.9 s | **error** (same) |
| encrypted-owner-only.pdf (opens without a password) | drawn | drawn | **error** (same) |
| encrypted-user-password.pdf | error message (pdf.js `PasswordException`) | error message | error |
| damaged-bad-xref.pdf | drawn (pdf.js rebuilds the xref) | drawn | **error** (same) |
| damaged-truncated.pdf | error message (`InvalidPDFException`) | error message | error |
| damaged-garbage.pdf | error message (`InvalidPDFException`) | error message | error |

Library-level check (Node, same pdf.js build, outside the app) gives the same split: 7 open, truncated and garbage give
`InvalidPDFException`, and the user-password file gives `PasswordException`.

### 1.2 Checks you asked for

- **Worker version matches the library.** `public/pdf.worker.min.mjs` is copied from the installed package by
  `scripts/copy-pdf-worker.mjs` (postinstall, predev, prebuild). Both are 4.10.38 (the version string in the worker).
  It is served as `application/javascript`, 200, or 304 on reload, in all 3 browsers. No "API version does not match
  the Worker version" error anywhere.
- **CSP: there is none.** Nothing in `next.config.ts` (no `headers()`), `src/middleware.ts` (only swaps the
  Authorization header), the API (only `X-Content-Type-Options` on the download), `Dockerfile` or `docker-compose.yml`.
  So a CSP blocking the worker, `blob:` or `wasm-eval` is ruled out today. If a CSP is added later, it needs
  `worker-src 'self'` and `img-src blob:` for the image preview.
- **Raw `/api/documents/{id}/download`, Chromium and WebKit:** 200, `content-type: application/pdf`, correct
  `content-length`, `content-disposition: attachment; filename=…; filename*=UTF-8''…`, `x-content-type-options: nosniff`,
  `etag: F7DCE0A274CC2492` (**unquoted, which RFC 9110 doesn't allow**: not the cause, but worth fixing),
  `last-modified`. It goes through the Next middleware and rewrite unchanged (`server: Kestrel` kept).
- **Raw `/download`, Firefox:** status 204, headers only `cache-control: no-cache`, `pragma: no-cache`,
  `connection: close`, empty body. The API logged a 200 for those same requests (`api.log`, "Successfully serving
  download"). curl replaying Firefox's exact request (every header, cookie included) through :3000 gets 200 with the
  full body.
- **Console:** no error in any browser for any fixture. The 2 or 3 warnings are unrelated (Next `viewport` metadata
  warning, ONSSA logo aspect ratio). **The preview swallows every failure** (`catch {}` in `preview-dialog.tsx:59`,
  `:196`, `:310`, `:344`), so neither the console nor any log says why a preview failed. That is why the Firefox
  failure was invisible without the in-page probe.
- **Network:** each open fetches the file **twice** in dev (React StrictMode runs the fetch effect twice). The read is
  still reported once, because of a ref guard. In production builds it fetches once.

### 1.3 Root cause

**A. Firefox (Playwright build): all PDFs fail. Cause: the `Content-Disposition` header on `/download`.**

Isolated with a local server that serves the same PDF while varying one header at a time, using `fetch()` in each
engine:

| Response header | Firefox | Chromium | WebKit |
|---|---|---|---|
| none | 200, 1311 B | 200 | 200 |
| `Content-Disposition: attachment; …` | **204, 0 B** | 200 | 200 |
| `Content-Disposition: inline; …` | **204, 0 B** | 200 | 200 |
| unquoted ETag only | 200 | 200 | 200 |
| the API's exact header set | **204, 0 B** | 200 | 200 |

`acceptDownloads: false` changes nothing. **Unverified:** whether stock Firefox does the same. There is no stock
Firefox on this machine. Playwright's Firefox is patched to detect downloads from that header, and stock Firefox
normally lets `fetch` read such responses. So this is most likely a test-browser artifact, but it decides whether
"Playwright passes in 3 browsers" is reachable. Two-second check you can run in a real Firefox, on a DAO page, in the
devtools console:

```js
fetch('/api/documents/<document id>/download', { credentials: 'include' }).then(async r => console.log(r.status, (await r.blob()).size))
```

200 with a size means a Playwright artifact; 204 with 0 means a real Firefox bug.

Proposed fix, either way: the preview asks for the file without `Content-Disposition`, for example
`GET /api/documents/{id}/download?disposition=none` (or a `/content` route), with the same permission check.
**This is an API change.** It is small and touches no permission or workflow rule (the same `GetDocumentForDownloadAsync`
check), but you scoped API changes out, so I'm flagging it for your OK. The "Télécharger" button keeps the
`attachment` response.

**B. In the other engines the preview works; the failures are "silent and generic":**

1. Password-protected PDFs show the same generic message as a broken file. There is no password prompt and no
   "protected" wording (pdf.js `PasswordException` is thrown away).
2. Damaged files: the message doesn't say the file is damaged, and the download fallback button isn't made the main
   action until after the failure (it is, through `variant`), but nothing explains why.
3. No error reaches the console or any telemetry (see `catch {}` above).
4. **Uploads over 30 MB are impossible.** Kestrel's default 30,000,000-byte request cap answers 400 "Request body
   too large" even with `FileStorage/DocumentManagement:MaxFileSize` raised, and the configured cap is 10 MB anyway.
   The UI says "10 Mo max". So a > 50 MB PDF can only exist through the replace-file path or legacy data. The preview
   handles 60 MB fine (1.4 s, Chromium), but holds the file 3 times in memory (Blob, ArrayBuffer, worker copy).

**C. The environment, in case this is the failure you saw:** the dev server running on :3000 before I restarted it was
started with `API_URL=http://localhost:5011/api` (from `.env.local`) while the API ran on 5010. Server-side token
validation failed (`ECONNREFUSED`) and `/dao/[id]` answered 500 ("Jest worker encountered 2 child process
exceptions"). I restarted it with `API_URL=http://localhost:5010/api`. `.env.test.local` also points E2E at 5011.

### 1.4 What counts as a read (`onRead('viewed')`): proposed definition

A read is recorded when, and only when:

1. the viewer is a required reader of this document (`reader && mustRead && not the uploader`, as today);
2. the content is **actually on screen**:
   - PDF: page 1's `render()` promise has resolved into a visible canvas;
   - image: the `<img>` has decoded (`img.decode()`), not only `onLoad`;
   - Word: docx-preview has finished and at least one page section exists;
   - Excel: the first sheet's table has been committed to the DOM (today it fires before the table renders);
3. and the dialog is open and the tab visible (`document.visibilityState === 'visible'`) at that moment;
4. **exactly once** per dialog opening. The server is already idempotent per (document, file version, user, stage),
   so the client must not POST twice either (StrictMode, zoom re-renders, re-opening a document already read);
5. **never on failure.** No read if the fetch fails, pdf.js throws, page 1's render fails or is cancelled, or the
   dialog closes before page 1 is drawn;
6. **"Lu" only after the server says so.** Today `markAsConsulted` adds the id before the POST and keeps it if the POST
   fails (`useDocumentConsultation.ts`, `setIds` before `fetch`, failure only logs a warning). The UI then says "Lu"
   and "enregistré comme lu" while the server, which enforces the gate, has nothing, and the validation later
   answers 409. Proposed: pending state, then "Lu" on 2xx, else an error with "Réessayer".
7. A download stays a separate read method (`'downloaded'`): recorded when the browser was handed the file, and only
   for formats the preview can't show? **Decision needed:** today a download counts as a read for every format. Keep
   that, or count downloads as reads only for .doc/.xls?

Tests to back it: unit (Vitest) on `PreviewDialog` with pdf.js mocked: drawn → 1 call; render error, fetch error,
password, closed before drawn → 0 calls; re-render, zoom and StrictMode → still 1 call; POST failure → no "Lu".
E2E per browser: a reader (SM at VALIDATION_SM) opens each fixture; the `DocumentConsultations` rows in SQL equal
exactly the drawn fixtures.

---

## 2. Role × DAO phase

Sources: `src/lib/phase-gating.ts` (document gates only: required pieces present, required pieces read);
`src/lib/required-documents-config.ts`; the API guard `Services/WorkflowWriteGuard.cs` (who may set which stage or
contract field); `Services/DossierPolicy.cs` (who may edit documents, which moves need reads); the role views
`src/app/dao/[id]/components/*-dao-view.tsx` and `sm-dao-actions/*`; the inbox rules `src/lib/task-inbox.ts`.

`phase-gating.ts` holds no role logic. The role rules live in the API guard (stages, contract fields) and in each
role's view (what shows up as an action).

| Phase (stage) | Role | Decision it owns | Blocked by | Next action (moves to) |
|---|---|---|---|---|
| ELABORATION | **ST** | Assemble and submit the DAO | Missing required pieces: Avis, RC, CPS, Note de présentation (v2; server `DossierPolicy.RequiredToSubmit`, 409 `DossierGate`) | "Soumettre pour validation" → VALIDATION_SM. After a return: "Corriger le DAO retourné" |
| ELABORATION | SM, CE, SB, SOR, TP | none (read-only) | | |
| VALIDATION_SM | **SM** | Validate or return the DAO, set the reference | Must have read the 4 required pieces, current version (client `checkPhaseGating` plus server `NeedsReads` VALIDATION_SM→VALIDATION_CE) | "Transmettre au CE" → VALIDATION_CE, or return → ELABORATION (comment required) |
| VALIDATION_CE | **CE** | Validate or return | Same reads (server gate VALIDATION_CE→VALIDATION_ESTIMATION_SB) | Validate → VALIDATION_ESTIMATION_SB, or return → VALIDATION_SM |
| VALIDATION_ESTIMATION_SB | **SB** | Validate the estimate (or validate with a reservation) | **Contradiction:** the server requires the reads (VALIDATION_ESTIMATION_SB→READY_FOR_PUBLICATION is read-gated), the v2 section says "La validation reste bloquée", and the "Documents à consulter" card says "Recommandé" (`gated=false`) | → READY_FOR_PUBLICATION (both outcomes; a rejection is kept as a reservation) |
| READY_FOR_PUBLICATION | **SM** | Sign the DAO, publish, transmit to the commission | Publishing needs an "Accord du DG" document (`hasDgApprovalDocument`) | Sign (`daoSigned`), publish (`isPublished`), transmit → TENDERING |
| TENDERING | **SM** | Record bids, close the call | Action date ≥ last action | "Clôturer et Passer à l’Attribution" → AWARDING |
| AWARDING | **SM** | Award each lot or mark it "infructueux"; mark the whole call "infructueux" | Every lot processed | → CONTRACTING (markets created), or → CLOSED (call infructueux) |
| CONTRACTING (per market) | **SM** | Holder signature, market approval, visa (≥ 1,000,000 MAD), notification, handover, final guarantee, service order (OS) | Each step waits for the previous one; ST signature; SB budget approval | OS issued → market → EXECUTION |
| CONTRACTING | **ST** | Technical signature (`signedByST`) | Holder has signed (ST view: `signedByHolder && !signedByST`) | Sign → SM approval |
| CONTRACTING | **SB** | Budget commitment (`budgetApproved`) | **Three different rules:** SB view `signedByST && !budgetApproved`; SM view `marketApproved && !budgetApproved`; inbox `holder && ST && marketApproved && !budgetApproved` | Approve → SM visa or notification |
| EXECUTION | **ST** | Ask for reception, suspension, termination | `execution.status === 'En cours'` (**never true, see ⚠ 1**) | "Demander la réception" → RECEPTION |
| EXECUTION | **SM** | Suspend or resume the service order, termination | | |
| RECEPTION | **ST** | Name the commission, validate provisional reception | ⚠ 1 | → LIQUIDATION |
| LIQUIDATION | **ST** | Certify the invoice; correct a rejected payment file; final reception | ⚠ 1 | Certify → SM; final reception → CLOSED |
| LIQUIDATION | **SM** | Start the payment file, resubmit after a rejection | Invoice certified, `payment.status === 'À traiter'` (⚠ 1) | → SOR review |
| LIQUIDATION | **SOR** | Validate or reject the payment file (comment required) | `payment.status === 'En examen SOR'` (⚠ 1) | → TP, or back to SM/ST |
| LIQUIDATION | **TP** | Pay or reject (comment required) | `payment.status === 'En examen TP'` (⚠ 1) | "Payé" → ST final reception |
| CLOSED | none | | | |

Document edits per stage (server `DossierPolicy.EditorsByStage`): ST (ELABORATION, EXECUTION, RECEPTION, CLOSED), SM
(VALIDATION_SM, READY_FOR_PUBLICATION, TENDERING, AWARDING), CE, SB at their validation stage, SM/ST/SB at
CONTRACTING, ST/SM/SOR/TP at LIQUIDATION.

### ⚠ Problems found in the rules (flagged, not changed)

1. **SOR and TP have nothing to do. Execution, reception and payment are never saved.** The API has no `Payment` and
   no project-level `Execution` model: both classes are commented out (`Models/Payment.cs`, `Models/Execution.cs`), and
   `ProjectMapper.cs:295,319,342-343` sets `Execution = null` and `Payment = null`. Every rule keyed on
   `project.payment` or `project.execution` (SOR/TP views, SOR/TP dashboards, ST execution/reception/liquidation, SM
   liquidation, task inbox) can never fire. SOR and TP dashboards will always show 0. The DB matches: no DAO beyond
   CONTRACTING, no Payment or Execution table. **Fixing this changes the data model and workflow, so it's outside your
   scope. Your call.**
2. **The ST's moves to RECEPTION and CLOSED probably don't save the DAO's stage** (code reading, not run, since no DAO
   is in that phase). `st-dao-view.tsx:593,751` set top-level `project.stage`, but the API reads `dao.stage`
   (`ProjectDto.Stage` is computed from `Dao`, read-only). The SM paths set `dao.stage`.
3. **SB budget approval is decided three ways** (table above), so the SB dashboard, the SB view and the SM's step
   tracker can disagree about the same market. The DB has a live case: market `c0e8472b` (CONTRACTING, nothing
   signed) is "waiting for ST signature" per the inbox (`!signedByST`), but not per the ST view (the holder hasn't
   signed).
4. **ST signature:** the inbox asks the ST to sign as soon as `!signedByST`; the ST view waits for the holder's
   signature. The ST sees a task on the dashboard and no button on the DAO.
5. **SB reads:** the server enforces them, but the "Documents à consulter" card says they're only recommended (see the
   VALIDATION_ESTIMATION_SB row).
6. **Dead rule:** `DossierPolicy` read-gates VALIDATION_CE→READY_FOR_PUBLICATION, but the guard never lets the CE set
   READY_FOR_PUBLICATION.
7. **Access scope:** the test ST (`dir-sg`) only sees `dir-daf` and `dir-dcfasp` (UserProjectAccess), not its own
   direction. Data, not code, but it shapes every dashboard count.

---

## 3. What I need from you before implementing

1. Do you confirm root cause A, and allow the small API change (preview without `Content-Disposition`, same
   permission check)? And can you run the console check in a real Firefox?
2. Do you confirm the read definition in §1.4, and the decision on downloads (point 7)?
3. ⚠ 1 (no payment/execution in the API): leave it out of scope? If so, the SOR and TP dashboards will be redesigned
   to say honestly that nothing can reach them yet.
4. ⚠ 2–5: may I align the client rules (inbox, views, card wording) on one rule per decision? That stays client-side,
   and the API guard is unchanged. For SB budget approval, which rule is right:
   `marketApproved && !budgetApproved` (the SM tracker's order)?

Sorting decision (for §3 of the task), from SIGAO_DB_RUN row counts: Daos/Projects 37, Documents 54, Lots 76,
ProjectHistories 87, Users 8, Markets 2. Every table the UI lists is under 100 rows and loaded whole already, so
**sorting and filtering stay in the browser**, on the existing table setup. Reconsider past about 2,000 rows per list.
