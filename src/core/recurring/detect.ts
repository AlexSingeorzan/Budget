import type { Cents, ISODate, Transaction } from '../model/types';
import { addDays, diffDays } from '../model/dates';
import { SUBSCRIPTION_HINTS } from '../categorize/seeds';

export type Cadence = 'weekly' | 'fortnightly' | 'monthly' | 'yearly';

export interface RecurringItem {
  merchant: string;
  label: string;
  categoryId: string | null;
  direction: 'in' | 'out';
  cadence: Cadence;
  avgAmountCents: Cents; // magnitude
  lastAmountCents: Cents;
  firstDate: ISODate;
  lastDate: ISODate;
  nextExpectedDate: ISODate;
  occurrences: number;
  isSubscription: boolean;
  /** % change from first to latest charge (price creep detection). */
  priceChangePct: number;
  /** Still active: last occurrence within ~1.5 cadences of today. */
  active: boolean;
}

const CADENCES: Array<{ cadence: Cadence; days: number; tolerance: number }> = [
  { cadence: 'weekly', days: 7, tolerance: 2 },
  { cadence: 'fortnightly', days: 14, tolerance: 3 },
  { cadence: 'monthly', days: 30.4, tolerance: 6 },
  { cadence: 'yearly', days: 365, tolerance: 25 },
];

/**
 * Detect recurring payments (bills, subscriptions, salary) by grouping
 * transactions per merchant+direction and testing interval regularity and
 * amount stability. Powers the cash-flow timeline, subscription audit and
 * several coach insights.
 */
export function detectRecurring(transactions: Transaction[], today: ISODate): RecurringItem[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.isTransfer || t.amountCents === 0) continue;
    const key = `${t.merchant}|${t.amountCents > 0 ? 'in' : 'out'}`;
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  const items: RecurringItem[] = [];
  for (const [key, txs] of groups) {
    if (txs.length < 3) continue;
    txs.sort((a, b) => a.date.localeCompare(b.date));
    const intervals: number[] = [];
    for (let i = 1; i < txs.length; i++) intervals.push(diffDays(txs[i - 1].date, txs[i].date));
    const med = median(intervals);
    const match = CADENCES.find((c) => Math.abs(med - c.days) <= c.tolerance);
    if (!match) continue;
    // Regularity: most intervals near the median.
    const regular = intervals.filter((d) => Math.abs(d - med) <= match.tolerance + 2).length / intervals.length;
    if (regular < 0.6) continue;
    // Amount stability: median absolute deviation within 25% of median amount.
    const amounts = txs.map((t) => Math.abs(t.amountCents));
    const medAmount = median(amounts);
    const mad = median(amounts.map((a) => Math.abs(a - medAmount)));
    if (medAmount === 0 || mad / medAmount > 0.25) continue;

    const direction = key.endsWith('|in') ? 'in' : 'out';
    const last = txs[txs.length - 1];
    const first = txs[0];
    const nextExpectedDate = addDays(last.date, Math.round(med));
    items.push({
      merchant: first.merchant,
      label: first.description,
      categoryId: last.categoryId,
      direction,
      cadence: match.cadence,
      avgAmountCents: Math.round(amounts.reduce((s, a) => s + a, 0) / amounts.length),
      lastAmountCents: Math.abs(last.amountCents),
      firstDate: first.date,
      lastDate: last.date,
      nextExpectedDate,
      occurrences: txs.length,
      isSubscription:
        direction === 'out' &&
        (SUBSCRIPTION_HINTS.test(first.merchant) || last.categoryId === 'subscriptions' || last.categoryId === 'gym'),
      priceChangePct:
        Math.abs(first.amountCents) > 0
          ? Math.round(((Math.abs(last.amountCents) - Math.abs(first.amountCents)) / Math.abs(first.amountCents)) * 100)
          : 0,
      active: diffDays(last.date, today) <= med * 1.6,
    });
  }
  return items.sort((a, b) => b.avgAmountCents - a.avgAmountCents);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Active outgoing subscriptions with their total monthly-equivalent cost. */
export function subscriptionAudit(items: RecurringItem[]): { items: RecurringItem[]; monthlyTotalCents: Cents } {
  const subs = items.filter((i) => i.isSubscription && i.active);
  const monthlyTotalCents = subs.reduce((s, i) => s + monthlyEquivalent(i), 0);
  return { items: subs, monthlyTotalCents };
}

export function monthlyEquivalent(item: RecurringItem): Cents {
  switch (item.cadence) {
    case 'weekly': return Math.round((item.avgAmountCents * 52) / 12);
    case 'fortnightly': return Math.round((item.avgAmountCents * 26) / 12);
    case 'monthly': return item.avgAmountCents;
    case 'yearly': return Math.round(item.avgAmountCents / 12);
  }
}
