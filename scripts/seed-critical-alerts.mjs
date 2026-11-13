#!/usr/bin/env node
/**
 * Seeds the LOCAL stack with example DAOs that raise the alert centre's critical alerts (GET /api/alerts,
 * SIGAO-API Utilities/AlertRules.cs): a passed launch, a dossier stalled with each validator, a returned DAO left
 * uncorrected, an overdue opening of bids, an overdue market approval, the SB's reserve, a dossier nobody can act on,
 * and a contracting without a market.
 *
 * How: the dossiers are created and moved along through the API (ST creates, the Admin PATCHes the stages, bids and
 * markets, as the workflow test does). The API refuses actions dated in the past, and critical alerts are about the
 * past, so their history and launch dates are then moved back in SQL (sqlcmd, Windows auth). Local only: it refuses a
 * non-localhost API or SQL server.
 *
 * Usage (from SIGAO-3): node scripts/seed-critical-alerts.mjs
 *   SEED_SQL_SERVER (default .\SQLEXPRESS01), SEED_SQL_DATABASE (default SIGAO_DB_RUN)
 * Titles start with "Exemple alerte" so they are easy to find (/daos?q=Exemple alerte). Running it again adds a new set.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local') });
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
const SQL_SERVER = process.env.SEED_SQL_SERVER ?? '.\\SQLEXPRESS01';
const SQL_DB = process.env.SEED_SQL_DATABASE ?? 'SIGAO_DB_RUN';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  console.error(`Refusing to seed a non-local API: ${API}`);
  process.exit(1);
}
if (!/^(\.|localhost|127\.0\.0\.1|\(local\))(\\|$|,)/i.test(SQL_SERVER)) {
  console.error(`Refusing a non-local SQL server: ${SQL_SERVER}`);
  process.exit(1);
}

const env = k => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing ${k} in .env.test.local`);
  return v;
};

async function login(prefix) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env(`${prefix}_EMAIL`), password: env(`${prefix}_PASSWORD`) }),
  });
  if (!r.ok) throw new Error(`login ${prefix}: ${r.status} (wait a minute if 429)`);
  return r.json();
}

async function call(token, method, p, body) {
  const r = await fetch(`${API}/${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${p}: ${r.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

const st = await login('TEST_USER_ST');
const admin = await login('TEST_USER_ADMIN');
const masters = await call(st.token, 'GET', 'projectMasters');
const master = masters.find(m => m.directionId === 'dir-daf') ?? masters[0];
if (!master) throw new Error('No project master to attach the DAOs to: run scripts/design-audit/seed-worst-case.mjs first');

const today = new Date().toISOString().slice(0, 10);
const history = (action, stage, userId = admin.user.id, details) => ({
  timestamp: new Date().toISOString(),
  actionDate: today,
  userId,
  action,
  stage,
  ...(details ? { details } : {}),
});

/** ST creates the DAO (dir-daf / div-drh, where the test users work, unless told otherwise) */
async function create(title, { directionId = 'dir-daf', divisionId = 'div-drh', lots = [400_000, 250_000], creator = st } = {}) {
  const project = await call(creator.token, 'POST', 'projects', {
    projectMasterId: master.id,
    initiatorId: st.user.id,
    directionId,
    divisionId,
    dao: {
      title: `Exemple alerte : ${title}`,
      description: 'Dossier d’exemple créé pour le centre d’alertes (scripts/seed-critical-alerts.mjs).',
      stage: 'ELABORATION',
      priority: 'Élevée',
      nature: 'Fournitures',
      passationMode: 'AO',
      expectedLaunchDate: today,
      lots: lots.map((budget, i) => ({ lotNumber: String(i + 1), title: `Lot ${i + 1}`, description: '', estimatedBudget: budget })),
      documents: [],
    },
    history: [history('DAO_CREATED', 'ELABORATION', st.user.id)],
  });
  return project.id;
}

/** GET the whole project as the views do, change it, PATCH it back with the new history entries (as Admin) */
async function step(id, change, entries) {
  const p = await call(admin.token, 'GET', `projects/${id}/full`);
  change(p);
  p.history = entries;
  await call(admin.token, 'PATCH', `projects/${id}`, p);
}
const toStage = stage => p => {
  p.stage = stage;
  p.dao.stage = stage;
};

/** Per project: [history action, days ago]; launch: days from today (negative: past); everything else is older */
const backdating = [];
const plan = (id, label, events, launchDays) => backdating.push({ id, label, events, launchDays });

// A. Planned launch passed 20 days ago, waiting on the SM for 20 days → SM: launch late (critical), stalled (critical)
{
  const id = await create('lancement dépassé, en attente du SM depuis 3 semaines');
  await step(id, toStage('VALIDATION_SM'), [history('DAO_SUBMITTED_SM', 'VALIDATION_SM', st.user.id)]);
  plan(id, 'A · SM · lancement dépassé + attente 20 j', [['DAO_SUBMITTED_SM', 20]], -20);
}

// B. With the CE for 16 days, launch still ahead → CE: stalled (critical)
{
  const id = await create('bloqué au contrôle d’État depuis 16 jours');
  await step(id, toStage('VALIDATION_SM'), [history('DAO_SUBMITTED_SM', 'VALIDATION_SM', st.user.id)]);
  await step(id, toStage('VALIDATION_CE'), [history('DAO_SENT_TO_CE', 'VALIDATION_CE')]);
  plan(id, 'B · CE · attente 16 j', [['DAO_SUBMITTED_SM', 18], ['DAO_SENT_TO_CE', 16]], 40);
}

// C. Returned to the ST 18 days ago and not corrected; launch passed 5 days ago → ST: correction stalled (critical)
{
  const id = await create('retourné au service technique, non corrigé depuis 18 jours');
  await step(id, toStage('VALIDATION_SM'), [history('DAO_SUBMITTED_SM', 'VALIDATION_SM', st.user.id)]);
  await step(
    id,
    p => {
      toStage('ELABORATION')(p);
      p.dao.revisions = [
        ...(p.dao.revisions ?? []),
        { userId: admin.user.id, from: 'SM', comment: 'Compléter le CPS et joindre la note de présentation.', date: new Date().toISOString(), treated: false },
      ];
    },
    [history('DAO_RETURNED_TO_ST', 'ELABORATION', admin.user.id, 'Compléter le CPS et joindre la note de présentation.')]
  );
  plan(id, 'C · ST · retourné 18 j + lancement dépassé 5 j', [['DAO_SUBMITTED_SM', 22], ['DAO_RETURNED_TO_ST', 18]], -5);
}

// D. Launched by the CE 45 days ago, bids not opened: opening was due 21 days after → SM: opening overdue 24 days (critical)
{
  const id = await create('ouverture des plis dépassée de plus de 3 semaines');
  for (const [stage, action] of [
    ['VALIDATION_SM', 'DAO_SUBMITTED_SM'],
    ['VALIDATION_CE', 'DAO_SENT_TO_CE'],
    ['READY_FOR_PUBLICATION', 'DAO_VALIDATED_CE'],
    ['TENDERING', 'TENDER_PUBLISHED'],
  ])
    await step(id, toStage(stage), [history(action, stage)]);
  plan(id, 'D · SM · ouverture des plis en retard 24 j', [['DAO_SUBMITTED_SM', 55], ['DAO_SENT_TO_CE', 50], ['DAO_VALIDATED_CE', 45], ['TENDER_PUBLISHED', 44]], -45);
}

// E. A contracting market both sides signed, not approved: approval was due 34 days ago → SM: approval overdue (critical)
{
  const id = await create('approbation du marché en retard de plus d’un mois', { lots: [600_000] });
  for (const [stage, action] of [
    ['VALIDATION_SM', 'DAO_SUBMITTED_SM'],
    ['VALIDATION_CE', 'DAO_SENT_TO_CE'],
    ['READY_FOR_PUBLICATION', 'DAO_VALIDATED_CE'],
    ['TENDERING', 'TENDER_PUBLISHED'],
    ['AWARDING', 'BIDDING_CLOSED_OPENING_PLIS'],
  ])
    await step(id, toStage(stage), [history(action, stage)]);
  await step(
    id,
    p => {
      p.dao.lots[0].bids = [
        { id: '', lotId: '', companyName: 'Société Atlas Labo', taxId: '001234567000089', amount: 585_000, executionTimeframe: '3 Mois', submissionDate: today, observations: '' },
      ];
    },
    [history('MANUAL_BID_ADDED', 'AWARDING')]
  );
  await step(
    id,
    p => {
      const lot = p.dao.lots[0];
      lot.awardedBidId = lot.bids[0].id;
      p.markets = [
        { id: '', reference: 'AUTO_GENERATE', stage: 'CONTRACTING', lots: [{ id: lot.id }], contract: { content: '', signedByST: false } },
      ];
      toStage('CONTRACTING')(p);
    },
    [history('DEFINITIVE_JUDGEMENT', 'CONTRACTING')]
  );
  await step(
    id,
    p => {
      p.markets[0].contract.signedByHolder = true;
      p.markets[0].contract.signedByST = true;
    },
    [history('MARKET_SIGNED_HOLDER', 'CONTRACTING'), history('CONTRACT_SIGNED_ST', 'CONTRACTING', st.user.id)]
  );
  plan(
    id,
    'E · SM · approbation du marché en retard 34 j',
    [['DAO_SUBMITTED_SM', 100], ['DAO_SENT_TO_CE', 95], ['DAO_VALIDATED_CE', 90], ['TENDER_PUBLISHED', 88], ['BIDDING_CLOSED_OPENING_PLIS', 69], ['MANUAL_BID_ADDED', 68], ['DEFINITIVE_JUDGEMENT', 49], ['MARKET_SIGNED_HOLDER', 40], ['CONTRACT_SIGNED_ST', 38]],
    -90
  );
}

// F. The SB's reserve on the estimation 15 days ago, launch passed 10 days ago → SM: launch late + stalled (critical)
{
  const id = await create('réserve du service budget, lancement dépassé');
  for (const [stage, action] of [
    ['VALIDATION_SM', 'DAO_SUBMITTED_SM'],
    ['VALIDATION_CE', 'DAO_SENT_TO_CE'],
    ['VALIDATION_ESTIMATION_SB', 'DAO_VALIDATED_CE'],
    ['READY_FOR_PUBLICATION', 'DAO_ESTIMATION_REJECTED_SB'],
  ])
    await step(id, toStage(stage), [history(action, stage, admin.user.id, action === 'DAO_ESTIMATION_REJECTED_SB' ? 'Estimation du lot 2 sous-évaluée.' : undefined)]);
  plan(id, 'F · SM · réserve du SB + lancement dépassé 10 j', [['DAO_SUBMITTED_SM', 30], ['DAO_SENT_TO_CE', 25], ['DAO_VALIDATED_CE', 20], ['DAO_ESTIMATION_REJECTED_SB', 15]], -10);
}

// G. At the CE in a direction where no active CE account has access (dir-dca) → Admin / FunctionalAdmin: nobody can act
{
  const id = await create('personne ne peut valider (aucun CE sur la direction)', {
    directionId: 'dir-dca',
    divisionId: 'div-dpa',
    creator: admin,
  });
  await step(id, toStage('VALIDATION_SM'), [history('DAO_SUBMITTED_SM', 'VALIDATION_SM')]);
  await step(id, toStage('VALIDATION_CE'), [history('DAO_SENT_TO_CE', 'VALIDATION_CE')]);
  plan(id, 'G · Admin · aucun CE actif sur dir-dca', [['DAO_SUBMITTED_SM', 9], ['DAO_SENT_TO_CE', 8]], 25);
}

// H. In contracting without any market → SM: contracting without market (warning, workflow)
{
  const id = await create('contractualisation sans marché rattaché');
  for (const [stage, action] of [
    ['VALIDATION_SM', 'DAO_SUBMITTED_SM'],
    ['VALIDATION_CE', 'DAO_SENT_TO_CE'],
    ['READY_FOR_PUBLICATION', 'DAO_VALIDATED_CE'],
    ['TENDERING', 'TENDER_PUBLISHED'],
    ['AWARDING', 'BIDDING_CLOSED_OPENING_PLIS'],
    ['CONTRACTING', 'DEFINITIVE_JUDGEMENT'],
  ])
    await step(id, toStage(stage), [history(action, stage)]);
  plan(id, 'H · SM · contractualisation sans marché', [['DAO_SUBMITTED_SM', 40], ['DAO_SENT_TO_CE', 38], ['DAO_VALIDATED_CE', 36], ['TENDER_PUBLISHED', 35], ['BIDDING_CLOSED_OPENING_PLIS', 14], ['DEFINITIVE_JUDGEMENT', 3]], -36);
}

// ---- move the dates back (the API only accepts today's)
const sqlDate = days => `DATEADD(day, ${-days}, CAST(CAST(GETDATE() AS date) AS datetime2))`;
const q = s => `N'${String(s).replace(/'/g, "''")}'`;
let sql = 'SET NOCOUNT ON;\nSET XACT_ABORT ON;\nBEGIN TRAN;\n';
for (const { id, events, launchDays } of backdating) {
  const oldest = Math.max(...events.map(([, d]) => d)) + 5;
  // everything first at the oldest date (creation, drafts), then each event at its own
  sql += `UPDATE ProjectHistories SET ActionDate = ${sqlDate(oldest)}, [Timestamp] = DATEADD(hour, 8, ${sqlDate(oldest)}), CreatedAt = DATEADD(hour, 8, ${sqlDate(oldest)}) WHERE ProjectId = ${q(id)};\n`;
  for (const [action, days] of events)
    sql += `UPDATE ProjectHistories SET ActionDate = ${sqlDate(days)}, [Timestamp] = DATEADD(hour, 9, ${sqlDate(days)}), CreatedAt = DATEADD(hour, 9, ${sqlDate(days)}) WHERE ProjectId = ${q(id)} AND Action = ${q(action)};\n`;
  sql += `UPDATE Daos SET ExpectedLaunchDate = ${sqlDate(-launchDays)} WHERE ProjectId = ${q(id)};\n`;
}
sql += 'COMMIT;\n';
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sigao-seed-')), 'backdate.sql');
fs.writeFileSync(file, sql);
// Windows auth: a SQLCMDUSER / SQLCMDPASSWORD in the environment would clash with -E
const sqlEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^SQLCMD/i.test(k)));
execFileSync('sqlcmd', ['-C', '-b', '-I', '-S', SQL_SERVER, '-d', SQL_DB, '-E', '-i', file], { stdio: 'inherit', env: sqlEnv });

console.log(`Seeded ${backdating.length} example DAOs (titles "Exemple alerte : …"):`);
for (const { id, label } of backdating) console.log(`  ${label}  →  /dao/${id}`);
