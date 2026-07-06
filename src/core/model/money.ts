import type { Cents } from './types';

const eur = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const eurWhole = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

/** €1,234.56 */
export function fmt(cents: Cents): string {
  return eur.format(cents / 100);
}

/** €1,235 — for dashboards where cents are noise. */
export function fmtWhole(cents: Cents): string {
  return eurWhole.format(Math.round(cents / 100));
}

/** +€12.00 / −€12.00 */
export function fmtSigned(cents: Cents): string {
  const s = fmt(Math.abs(cents));
  return cents < 0 ? `−${s}` : `+${s}`;
}

/**
 * Parse a statement amount string into cents.
 * Handles "1,234.56", "€12.00", "-€5", "12.00-", "(12.00)" and continental "1.234,56".
 */
export function parseAmountCents(raw: string): Cents | null {
  let s = raw.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith('-')) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (s.startsWith('-') || s.startsWith('−')) {
    negative = true;
    s = s.slice(1);
  }
  s = s.replace(/[€$£\s]/g, '');
  if (!s) return null;
  // Continental format: 1.234,56 → 1234.56
  if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(parseFloat(s) * 100);
  return negative ? -cents : cents;
}

export function clampCents(v: number): Cents {
  return Math.max(0, Math.round(v));
}
