#!/usr/bin/env node
/**
 * Seeds the LOCAL dev API with worst-case data for the visual audit: long French titles with accents, a DAO with
 * many lots and 12-digit budgets, enough DAOs to paginate. Local/test databases only — it refuses any API that is
 * not on localhost.
 *
 * Usage: node scripts/design-audit/seed-worst-case.mjs
 * Reads credentials from .env.test.local, writes the created ids to docs/design-audit/out/seed.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local') });
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  console.error(`Refusing to seed a non-local API: ${API}`);
  process.exit(1);
}
const OUT = path.resolve(process.cwd(), 'docs/design-audit/out');
fs.mkdirSync(OUT, { recursive: true });

async function login(email, password) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error(`login ${email}: ${r.status}`);
  return r.json();
}
async function call(token, method, p, body) {
  const r = await fetch(`${API}/${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${p}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

const LONG_TITLES = [
  'Acquisition, installation et mise en service d’équipements de laboratoire d’analyses phytosanitaires et vétérinaires pour les postes frontaliers de Tanger Med, Bab Sebta et Guerguerat',
  'Travaux d’aménagement, de réhabilitation énergétique et de mise en conformité sécurité-incendie des bâtiments régionaux de Béni Mellal-Khénifra',
  'Prestations de maîtrise d’œuvre complète pour la construction du siège régional de Dakhla-Oued Ed-Dahab (études, suivi, réception)',
  'Fourniture de réactifs, consommables et kits de diagnostic sérologique — accord-cadre à bons de commande, exercice budgétaire 2027',
  'Élaboration du schéma directeur des systèmes d’information et accompagnement à la conduite du changement',
  'Entretien préventif et curatif des véhicules de service — parc régional de l’Oriental',
  'Gardiennage, sécurité et surveillance électronique des sites centraux et régionaux',
  'Étude d’impact environnemental et socio-économique du programme de lutte contre la peste des petits ruminants',
  'Formation certifiante des agents de contrôle aux normes ISO/IEC 17025 et ISO 22000',
  'Achat de matériel informatique : postes de travail, écrans, onduleurs et périphériques',
];
const LOT_TITLES = [
  'Équipements d’analyse chromatographique (HPLC, GC-MS) et accessoires associés',
  'Hottes à flux laminaire, autoclaves et étuves de stérilisation',
  'Réfrigérateurs et congélateurs médicaux −80 °C avec télésurveillance',
  'Mobilier de laboratoire résistant aux produits chimiques',
  'Verrerie, consommables à usage unique et petit matériel',
  'Formation des utilisateurs et maintenance préventive sur trois ans',
  'Logiciel de gestion des échantillons (LIMS) et interfaçage',
  'Groupe électrogène de secours 250 kVA et inverseur automatique',
  'Travaux de génie civil, cloisonnement et faux-plafonds',
  'Climatisation de précision et traitement d’air en salle blanche',
  'Réseau informatique, câblage structuré catégorie 6A',
  'Contrôle d’accès, vidéosurveillance et détection d’intrusion',
  'Signalétique, affichage réglementaire et plans d’évacuation',
  'Assurance tous risques chantier et responsabilité civile décennale',
  'Transport, dédouanement et livraison sur les sites frontaliers',
  'Lot réservé aux petites et moyennes entreprises, coopératives et auto-entrepreneurs',
];

const env = k => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing ${k} in .env.test.local`);
  return v;
};

const st = await login(env('TEST_USER_ST_EMAIL'), env('TEST_USER_ST_PASSWORD'));
const me = st.user;
// The test ST user creates DAOs through its project access (DAF), not in its home division; the existing E2E data
// lives in DAF/DRH too, so the seeded rows show up next to it.
const directionId = process.env.SEED_DIRECTION_ID ?? 'dir-daf';
const divisionId = process.env.SEED_DIVISION_ID ?? 'div-drh';
const launch = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10) + 'T00:00:00';

let master;
for (const token of [st.token]) {
  try {
    await call(token, 'POST', 'projectMasters', {
      identifier: `DAF-DRH-${String(Date.now()).slice(-6)}`,
      title:
        'Programme national de modernisation des infrastructures de contrôle sanitaire et phytosanitaire aux frontières — tranche 2026-2028',
      description:
        'Projet-cadre pluriannuel couvrant les postes frontaliers terrestres, portuaires et aéroportuaires ; financement mixte budget général et coopération internationale.',
      directionId,
      divisionId,
      priority: 'Élevée',
      expectedLaunchDate: launch,
      nature: 'Fournitures',
      passationMode: 'AO',
      isPpm: true,
    });
    const all = await call(token, 'GET', 'projectMasters');
    master = all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    break;
  } catch (e) {
    console.warn(`projectMasters as ST: ${e.message}`);
  }
}
if (!master) throw new Error('Could not create a project master');

const created = { masterId: master.id, worstDaoId: null, daoIds: [] };
const mkProject = (title, lots, i) => ({
  projectMasterId: master.id,
  initiatorId: me.id,
  directionId,
  divisionId,
  dao: {
    title,
    description:
      i === 0
        ? 'Dossier d’appel d’offres ouvert national, allotissement en seize lots ; les soumissionnaires peuvent répondre à un ou plusieurs lots. Les montants s’entendent toutes taxes comprises (TTC).'
        : '',
    stage: 'ELABORATION',
    priority: ['Élevée', 'Moyenne', 'Faible'][i % 3],
    nature: ['Fournitures', 'Travaux', 'Services'][i % 3],
    passationMode: 'AO',
    expectedLaunchDate: launch,
    lots,
    documents: [],
  },
  history: [
    {
      timestamp: new Date().toISOString(),
      userId: me.id,
      role: 'ST',
      action: 'DAO_DRAFT_SAVED',
      stage: 'ELABORATION',
      actionDate: new Date().toISOString().slice(0, 10),
    },
  ],
});

// 1 worst-case DAO: 16 lots, 12-digit budgets with cents
const worstLots = LOT_TITLES.map((t, k) => ({
  lotNumber: String(k + 1),
  title: t,
  description: k % 3 === 0 ? 'Prescriptions techniques détaillées au CPS, chapitre III, articles 12 à 27.' : '',
  estimatedBudget: [128_450_375.5, 9_870_000, 1_234_567_890.25, 45_000, 312_908_440, 7_500][k % 6],
}));
const worst = await call(st.token, 'POST', 'projects', mkProject(LONG_TITLES[0], worstLots, 0));
created.worstDaoId = worst.id;
created.daoIds.push(worst.id);

// 23 more, so lists paginate and wrap
for (let i = 1; i < 24; i++) {
  const t = `${LONG_TITLES[i % LONG_TITLES.length]}${i >= LONG_TITLES.length ? ` (lot de relance n° ${i})` : ''}`;
  const lots = Array.from({ length: (i % 4) + 1 }, (_, k) => ({
    lotNumber: String(k + 1),
    title: LOT_TITLES[(i + k) % LOT_TITLES.length],
    description: '',
    estimatedBudget: 250_000 * (i + 1) * (k + 1) + 0.75,
  }));
  const p = await call(st.token, 'POST', 'projects', mkProject(t, lots, i));
  created.daoIds.push(p.id);
}

fs.writeFileSync(path.join(OUT, 'seed.json'), JSON.stringify(created, null, 2));
console.log(`Seeded master ${master.id}, ${created.daoIds.length} DAOs (worst-case ${created.worstDaoId}) → docs/design-audit/out/seed.json`);
