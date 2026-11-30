'use client';

import * as React from 'react';

/** Text/background pairs the app uses, with the WCAG minimum each must meet. */
export const TOKEN_PAIRS: { fg: string; bg: string; use: string; min: number }[] = [
  { fg: '--foreground', bg: '--background', use: 'Texte courant', min: 4.5 },
  { fg: '--muted-foreground', bg: '--background', use: 'Texte secondaire', min: 4.5 },
  { fg: '--muted-foreground', bg: '--muted', use: 'Texte secondaire sur fond gris', min: 4.5 },
  { fg: '--primary-foreground', bg: '--primary', use: 'Bouton principal', min: 4.5 },
  { fg: '--primary', bg: '--background', use: 'Lien, élément actif', min: 4.5 },
  { fg: '--primary-text', bg: '--muted', use: 'Texte d’action sur teinte (pire cas : surface grise)', min: 4.5 },
  { fg: '--muted-foreground', bg: '--card', use: 'Texte secondaire sur carte', min: 4.5 },
  { fg: '--destructive', bg: '--muted', use: 'Texte d’erreur sur fond gris', min: 4.5 },
  { fg: '--destructive-foreground', bg: '--destructive', use: 'Bouton destructif', min: 4.5 },
  { fg: '--destructive', bg: '--background', use: 'Texte d’erreur', min: 4.5 },
  { fg: '--success-foreground', bg: '--success', use: 'Bouton succès', min: 4.5 },
  { fg: '--success', bg: '--background', use: 'Texte succès', min: 4.5 },
  { fg: '--warning-foreground', bg: '--warning', use: 'Bouton / badge plein avertissement', min: 4.5 },
  { fg: '--warning-text', bg: '--background', use: 'Texte avertissement', min: 4.5 },
  { fg: '--input', bg: '--background', use: 'Bordure de champ (non textuel)', min: 3 },
  { fg: '--ring', bg: '--background', use: 'Anneau de focus (non textuel)', min: 3 },
];

function hslVarToRgb(value: string): [number, number, number] | null {
  const m = value.trim().match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  if (!m) return null;
  const h = Number(m[1]) / 360;
  const s = Number(m[2]) / 100;
  const l = Number(m[3]) / 100;
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)];
}

const luminance = ([r, g, b]: [number, number, number]) => {
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

export function contrastRatio(a: [number, number, number], b: [number, number, number]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const noSubscription = () => () => {};

function useCssVar(name: string) {
  return React.useSyncExternalStore(
    noSubscription,
    () => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    () => ''
  );
}

/** Swatches with the contrast measured live from globals.css, so the page can never drift from the code. */
export function ContrastTable() {
  return (
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">Paires de couleurs et contraste mesuré</caption>
      <thead>
        <tr className="border-b text-left">
          <th scope="col" className="p-2">
            Aperçu
          </th>
          <th scope="col" className="p-2">
            Usage
          </th>
          <th scope="col" className="p-2">
            Texte / fond
          </th>
          <th scope="col" className="p-2 text-right">
            Contraste
          </th>
          <th scope="col" className="p-2">
            Minimum
          </th>
        </tr>
      </thead>
      <tbody>
        {TOKEN_PAIRS.map(pair => (
          <PairRow key={`${pair.fg}-${pair.bg}`} {...pair} />
        ))}
      </tbody>
    </table>
  );
}

function PairRow({ fg, bg, use, min }: (typeof TOKEN_PAIRS)[number]) {
  const fgValue = useCssVar(fg);
  const bgValue = useCssVar(bg);
  const fgRgb = hslVarToRgb(fgValue);
  const bgRgb = hslVarToRgb(bgValue);
  const ratio = fgRgb && bgRgb ? contrastRatio(fgRgb, bgRgb) : null;
  const passes = ratio !== null && ratio >= min;
  return (
    <tr className="border-b">
      <td className="p-2">
        <span
          className="inline-flex h-9 w-20 items-center justify-center rounded-md border font-medium"
          style={{ color: `hsl(var(${fg}))`, background: `hsl(var(${bg}))` }}
        >
          Aa
        </span>
      </td>
      <td className="p-2">{use}</td>
      <td className="p-2 font-mono text-sm">
        {fg} / {bg}
      </td>
      <td className="p-2 text-right font-mono">{ratio ? `${ratio.toFixed(2)}:1` : '…'}</td>
      <td className="p-2">{ratio === null ? '' : passes ? `✓ ${min}:1` : `✗ ${min}:1 requis`}</td>
    </tr>
  );
}
