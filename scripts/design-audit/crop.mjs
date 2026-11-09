#!/usr/bin/env node
/**
 * Crops a region of a screenshot (for the findings in the audit report).
 * Usage: node scripts/design-audit/crop.mjs <in.png> <out.png> <x> <y> <w> <h>
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [input, output, x, y, w, h] = process.argv.slice(2);
const b64 = fs.readFileSync(path.resolve(input)).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: 1 });
await page.setContent(
  `<body style="margin:0;overflow:hidden"><img src="data:image/png;base64,${b64}" style="position:absolute;left:-${x}px;top:-${y}px"></body>`
);
await page.waitForLoadState('load');
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
await page.screenshot({ path: path.resolve(output) });
await browser.close();
