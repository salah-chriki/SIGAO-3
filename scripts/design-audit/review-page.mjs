#!/usr/bin/env node
/**
 * Builds docs/design-audit/out/review.html: every screen side by side at 375 / 1280 / 1440 px, one row per state,
 * and — when an "after" run exists — before and after under each other.
 *
 * Usage: node scripts/design-audit/review-page.mjs [--labels before,after]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const labels = (args.includes('--labels') ? args[args.indexOf('--labels') + 1] : 'before,after')
  .split(',')
  .filter(l => fs.existsSync(path.resolve('docs/design-audit/out', l, 'manifest.json')));
const OUT = path.resolve('docs/design-audit/out');
const runs = Object.fromEntries(labels.map(l => [l, JSON.parse(fs.readFileSync(path.join(OUT, l, 'manifest.json'), 'utf8'))]));
const findings = fs.existsSync(path.join(OUT, 'findings.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'findings.json'), 'utf8')) : [];

const invFile = path.join(OUT, labels[0] ?? 'before', 'inventory.json');
const inventory = fs.existsSync(invFile) ? JSON.parse(fs.readFileSync(invFile, 'utf8')).problems : [];
const first = runs[labels[0]] ?? [];
const ids = [...new Set(first.map(s => s.id))];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const rows = ids
  .map(id => {
    const meta = first.find(s => s.id === id);
    const tagged = findings.filter(f => f.screens?.includes(id));
    const perLabel = labels
      .map(label => {
        const shots = runs[label].filter(s => s.id === id);
        return `<div class="run"><div class="run-label">${label}</div><div class="shots">${shots
          .map(
            s => `<figure class="w${s.width}"><figcaption>${s.width}px${s.overflowX ? ` <b class="warn">↔ +${s.overflowX}px</b>` : ''}${s.error ? ` <b class="warn">${esc(s.error)}</b>` : ''}${s.finalUrl !== s.url ? ` <span class="muted">→ ${esc(s.finalUrl)}</span>` : ''}</figcaption><a href="${label}/${s.file}" target="_blank"><img loading="lazy" src="${label}/${s.file}" alt="${esc(id)} à ${s.width}px (${label})"></a></figure>`
          )
          .join('')}</div></div>`;
      })
      .join('');
    return `<section id="${id}" data-group="${esc(meta.group)}"><h2>${esc(id)} <span class="muted">${esc(meta.role ?? 'déconnecté')} · ${esc(meta.url)}${meta.note ? ` · ${esc(meta.note)}` : ''}</span></h2>${
      tagged.length ? `<ul class="findings">${tagged.map(f => `<li><a href="#f${f.n}">#${f.n}</a> ${esc(f.title)}</li>`).join('')}</ul>` : ''
    }${perLabel}</section>`;
  })
  .join('\n');

const groups = [...new Set(first.map(s => s.group))];
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SIGAO-3 — revue visuelle</title><style>
:root{--bg:#f6f7f9;--fg:#111827;--muted:#5b6472;--line:#d9dde3;--card:#fff;--warn:#b42318}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg)}
header{position:sticky;top:0;z-index:2;background:var(--card);border-bottom:1px solid var(--line);padding:12px 16px;display:flex;gap:12px;flex-wrap:wrap;align-items:center}
header h1{font-size:16px;margin:0 12px 0 0}header a{color:var(--fg);text-decoration:none;padding:2px 8px;border:1px solid var(--line);border-radius:6px;font-size:13px}
main{padding:16px}section{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px 16px;margin-bottom:16px}
h2{font-size:15px;margin:0 0 8px}.muted{color:var(--muted);font-weight:400}.warn{color:var(--warn)}
.run{margin-top:8px}.run-label{font:600 11px/1 system-ui;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin-bottom:4px}
.shots{display:grid;grid-template-columns:375fr 1280fr 1440fr;gap:12px;align-items:start}
figure{margin:0}figcaption{font-size:12px;color:var(--muted);margin-bottom:4px}img{width:100%;border:1px solid var(--line);border-radius:4px;display:block;max-height:1400px;object-fit:cover;object-position:top}
.findings{margin:0 0 8px;padding-left:18px;font-size:13px}
#top10 ol{padding-left:20px}#top10 li{margin-bottom:20px}code{font-size:12px}
.crops{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.crops img{width:auto;max-width:100%;max-height:220px;object-fit:contain}
.inv{width:100%;border-collapse:collapse;font-size:12px}.inv th,.inv td{border-bottom:1px solid var(--line);padding:4px 6px;text-align:left;vertical-align:top}
.inv .sev-high td:first-child{color:var(--warn);font-weight:600}.inv code{font-size:11px;word-break:break-all}
#inventory{overflow-x:auto}
@media (max-width:900px){.shots{grid-template-columns:1fr}}
</style></head><body>
<header><h1>SIGAO-3 · revue visuelle</h1>${groups.map(g => `<a href="#g-${esc(g)}">${esc(g)}</a>`).join('')}<span class="muted">${labels.join(' vs ')} · ${ids.length} écrans × 3 largeurs</span></header>
<main>
${findings.length ? `<section id="top10"><h2>Les 10 problèmes les plus visibles</h2><ol>${findings.map(f => `<li id="f${f.n}"><b>${esc(f.title)}</b> — ${esc(f.detail)} <br><code class="muted">${esc(f.where)}</code><br>Écrans : ${f.screens.map(s => `<a href="#${s}">${s}</a>`).join(' · ')}<div class="crops">${(f.crops ?? []).map(c => `<img src="${c}" alt="">`).join('')}</div></li>`).join('')}</ol></section>` : ''}
${inventory.length ? `<section id="inventory"><h2>Inventaire complet <span class="muted">${inventory.length} problèmes (règle × élément), vérifications DOM + axe sur chaque capture — détail et file:line dans ${esc(labels[0])}/inventory.md</span></h2>
<table class="inv"><thead><tr><th>Gravité</th><th>Règle</th><th>Élément</th><th>Exemple</th><th>Source</th><th>Écrans</th></tr></thead><tbody>${inventory
  .map(p => `<tr class="sev-${p.severity}"><td>${p.severity}</td><td>${esc(p.meaning)}<br><code class="muted">${esc(p.rule)}</code></td><td><code>${esc(p.where.slice(0, 90))}</code></td><td>${esc((p.samples[0] ?? p.details[0] ?? '').slice(0, 80))}</td><td><code>${esc(p.files.slice(0, 2).join(' '))}</code></td><td>${[...new Set(p.screens.map(s => s.split('@')[0]))].map(s => `<a href="#${s}">${s}</a>`).join(' ')}</td></tr>`)
  .join('')}</tbody></table></section>` : ''}
${groups.map(g => `<div id="g-${esc(g)}"></div>` + rows.split('\n').filter(r => r.includes(`data-group="${esc(g)}"`)).join('\n')).join('\n')}
</main></body></html>`;
fs.writeFileSync(path.join(OUT, 'review.html'), html);
console.log(`review.html: ${ids.length} screens, runs: ${labels.join(', ')}`);
