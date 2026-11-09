/**
 * Runs inside the page (page.evaluate). Self-contained: no imports, no closures.
 * Returns a census of the computed styles actually rendered, plus every rule-based problem found on screen.
 */
export function renderedChecks() {
  const vw = window.innerWidth;
  const census = {
    fontSize: {}, fontWeight: {}, lineHeight: {}, letterSpacing: {}, fontFamily: {}, color: {}, background: {},
    borderColor: {}, radius: {}, shadow: {}, borderWidth: {}, padding: {}, gap: {}, controlHeight: {},
  };
  const issues = [];
  const bump = (cat, v) => (census[cat][v] = (census[cat][v] ?? 0) + 1);
  const visible = el => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05;
  };
  const sel = el => {
    const parts = [];
    for (let n = el, i = 0; n && n !== document.body && i < 4; n = n.parentElement, i++) {
      let p = n.tagName.toLowerCase();
      if (n.id) p += `#${n.id}`;
      const cls = String(n.className?.baseVal ?? n.className ?? '').split(/\s+/).filter(Boolean).slice(0, 3);
      if (cls.length) p += `.${cls.join('.')}`;
      parts.unshift(p);
    }
    return parts.join(' > ').slice(0, 220);
  };
  const ownText = el =>
    [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const add = (rule, el, detail, extra = {}) =>
    issues.push({ rule, selector: sel(el), text: (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 120), detail, ...extra });

  const INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=checkbox],[role=switch],[role=combobox],[role=menuitem],[role=option],[tabindex]:not([tabindex="-1"])';
  const all = [...document.body.querySelectorAll('*')].filter(el => !el.closest('nextjs-portal,script,style,svg defs'));

  for (const el of all) {
    if (!visible(el)) continue;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const text = ownText(el);
    if (text) {
      bump('fontSize', s.fontSize);
      bump('fontWeight', s.fontWeight);
      bump('lineHeight', `${s.fontSize}/${s.lineHeight}`);
      bump('letterSpacing', s.letterSpacing);
      bump('fontFamily', s.fontFamily.split(',')[0].replace(/["']/g, ''));
      bump('color', s.color);
      const fs = parseFloat(s.fontSize);
      if (fs < 12) add('text-below-12px', el, `${s.fontSize}`);
      // Line box shorter than the glyphs + clipping container: accents and descenders get cut
      const lh = s.lineHeight === 'normal' ? fs * 1.2 : parseFloat(s.lineHeight);
      const clips = s.overflow !== 'visible' || s.overflowY !== 'visible' || s.textOverflow === 'ellipsis';
      if (clips && lh < fs * 1.2 && /[ÉÈÊËÀÂÎÏÔÛÙÇgjpqyÿ]/.test(text)) add('glyph-clipped', el, `font ${s.fontSize} / line ${lh.toFixed(1)}px with overflow hidden`);
      if ((s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
        const full = el.getAttribute('title') || el.closest('[title]')?.getAttribute('title');
        add('text-truncated', el, full ? 'truncated (title attribute present)' : 'truncated with no way to read the full text', { severity: full ? 'low' : 'high' });
      }
      // Numbers in tables without fixed-width digits / not right-aligned
      if (el.closest('td') && /^[\d\s  .,]+(MAD|DH|%|j)?$/.test(text) && /\d{3}/.test(text)) {
        if (!/tabular-nums/.test(s.fontVariantNumeric)) add('digits-proportional', el, `${text}`);
        const td = el.closest('td');
        if (getComputedStyle(td).textAlign !== 'right' && getComputedStyle(td).textAlign !== 'end') add('number-not-right-aligned', el, text);
      }
      if (el.closest('td') && fs < 14) add('table-text-below-14px', el, s.fontSize);
    }
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') bump('background', s.backgroundColor);
    const bw = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth];
    if (bw.some(w => w !== '0px')) {
      bump('borderWidth', bw.join(' '));
      bump('borderColor', s.borderTopColor);
    }
    if (s.borderRadius !== '0px') bump('radius', s.borderRadius);
    if (s.boxShadow !== 'none') bump('shadow', s.boxShadow.replace(/rgba?\([^)]*\)/g, 'c'));
    const pad = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft];
    if (pad.some(p => p !== '0px')) for (const p of new Set(pad)) if (p !== '0px') bump('padding', p);
    if (/flex|grid/.test(s.display) && s.gap && s.gap !== 'normal' && s.gap !== '0px') bump('gap', s.gap);
    // off-grid spacing (not a multiple of 4)
    for (const p of [...pad, s.marginTop, s.marginBottom, s.rowGap, s.columnGap]) {
      const n = parseFloat(p);
      if (n && n % 4 !== 0 && !Number.isNaN(n)) {
        add('off-grid-spacing', el, p);
        break;
      }
    }

    if (el.matches(INTERACTIVE)) {
      if (['BUTTON', 'INPUT', 'SELECT'].includes(el.tagName) || el.getAttribute('role') === 'combobox') bump('controlHeight', `${Math.round(r.height)}px`);
      // WCAG 2.5.8 target size (minimum) 24×24, inline links in text are exempt
      const inlineLink = el.tagName === 'A' && s.display === 'inline';
      const visuallyHidden = r.width <= 1 && r.height <= 1; // sr-only skip link
      if (!inlineLink && !visuallyHidden && (r.width < 24 || r.height < 24) && el.type !== 'checkbox' && el.type !== 'radio') add('target-below-24px', el, `${Math.round(r.width)}×${Math.round(r.height)}`);
      if (s.opacity !== '1' && (el.disabled || el.getAttribute('aria-disabled') === 'true')) add('disabled-by-opacity', el, `opacity ${s.opacity}`);
      const name = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.labels?.[0]?.innerText || el.getAttribute('placeholder') || '').trim();
      if (!name && !el.getAttribute('aria-labelledby')) add('no-accessible-name', el, el.tagName.toLowerCase());
    }
    if (el.getAttribute('aria-haspopup') && !el.matches('button,a[href],[tabindex]:not([tabindex="-1"])') && !['BUTTON', 'A', 'INPUT'].includes(el.tagName))
      add('popup-trigger-not-focusable', el, el.tagName.toLowerCase());

    // Unclipped content past the right edge
    if (r.right > vw + 1) {
      let a = el.parentElement, clipped = false;
      while (a && a !== document.documentElement) {
        const o = getComputedStyle(a).overflowX;
        if (o !== 'visible') { clipped = true; break; }
        a = a.parentElement;
      }
      if (!clipped && !(el.parentElement && el.parentElement.getBoundingClientRect().right > vw + 1)) add('overflows-viewport', el, `right edge at ${Math.round(r.right)}px (viewport ${vw})`);
    }
  }

  // Headings
  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible);
  const h1s = hs.filter(h => h.tagName === 'H1');
  if (h1s.length === 0) issues.push({ rule: 'no-h1', selector: 'document', text: '', detail: 'page has no h1' });
  if (h1s.length > 1) issues.push({ rule: 'several-h1', selector: 'document', text: h1s.map(h => h.innerText).join(' | ').slice(0, 160), detail: `${h1s.length} h1` });
  let prev = 0;
  for (const h of hs) {
    const lvl = Number(h.tagName[1]);
    if (prev && lvl > prev + 1) add('heading-level-skipped', h, `h${prev} → h${lvl}`);
    prev = lvl;
  }
  // Same heading level, different rendered size
  const byLevel = {};
  for (const h of hs) (byLevel[h.tagName] ??= new Set()).add(getComputedStyle(h).fontSize);
  for (const [lvl, sizes] of Object.entries(byLevel)) if (sizes.size > 1) issues.push({ rule: 'heading-sizes-vary', selector: lvl, text: '', detail: `${lvl}: ${[...sizes].join(', ')}` });

  // Copy
  const bodyText = document.body.innerText;
  if (/\bElaboration\b/.test(bodyText)) issues.push({ rule: 'copy-missing-accent', selector: 'text', text: 'Elaboration', detail: '« Élaboration »' });
  if (/'/.test(bodyText) && /’/.test(bodyText)) issues.push({ rule: 'copy-mixed-apostrophes', selector: 'text', text: (bodyText.match(/\w+'\w+/g) ?? []).slice(0, 4).join(', '), detail: "' and ’ on the same page" });
  if (/\.\.\./.test(bodyText) || [...document.querySelectorAll('[placeholder]')].some(i => /\.\.\./.test(i.placeholder)))
    issues.push({ rule: 'copy-three-dots', selector: 'text', text: '...', detail: 'use the ellipsis character …' });
  const STOP = /^(de|du|des|la|le|les|l|d|à|au|aux|et|ou|en|pour|par|sur|un|une|votre|vos)$/i;
  for (const h of [...hs, ...document.querySelectorAll('button,[role=tab],th,label')].filter(visible)) {
    const words = (h.innerText || '').replace(/[()]/g, '').split(/[\s’']+/).filter(w => w.length > 3 && !STOP.test(w));
    const caps = words.slice(1).filter(w => /^[A-ZÉÈÀÂÎÔÛ][a-zéèêàâîôûç]/.test(w));
    if (words.length >= 3 && caps.length >= 2 && caps.length >= (words.length - 1) * 0.5) add('copy-title-case', h, 'French uses sentence case');
  }
  const empties = new Set(
    [...document.querySelectorAll('td')].map(td => td.innerText.trim()).filter(t => ['-', '—', '–', 'N/A', 'n/a', ''].includes(t) && t !== '')
  );
  if (empties.size > 1) issues.push({ rule: 'copy-mixed-empty-markers', selector: 'td', text: [...empties].join(' '), detail: 'one empty-cell marker' });

  return { census, issues, scrollWidth: document.documentElement.scrollWidth, title: document.title };
}
