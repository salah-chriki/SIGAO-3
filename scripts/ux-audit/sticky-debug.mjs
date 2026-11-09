import dotenv from 'dotenv'; import path from 'node:path'; import { chromium } from '@playwright/test';
dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local'), quiet: true });
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }); const p = await ctx.newPage();
await p.goto('http://localhost:3000/login'); await p.getByLabel('Email').fill(process.env.TEST_USER_CE_EMAIL); await p.getByLabel('Mot de passe',{exact:true}).fill(process.env.TEST_USER_CE_PASSWORD); await p.locator('button[type=submit]').click(); await p.waitForURL(/dashboard/);
await p.locator('main tr:has-text("Validation CE") a[href^="/dao/"]:visible').first().click();
await p.waitForFunction(()=>document.querySelectorAll('[role=tab]').length>0); await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(()=>{ const b=[...document.querySelectorAll('main button')].find(x=>/Valider l’appel/.test(x.textContent)); if(!b) return 'no button'; let e=b.parentElement; const chain=[]; while(e&&e!==document.body){const cs=getComputedStyle(e); chain.push({t:e.tagName, c:(e.className||'').toString().slice(0,60), pos:cs.position, ov:cs.overflowX+'/'+cs.overflowY, h:Math.round(e.getBoundingClientRect().height)}); e=e.parentElement;} return chain.slice(0,10);}),null,1));
await b.close();
