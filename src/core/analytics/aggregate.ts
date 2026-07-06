import type { Category, Cents, ISODate, MonthKey, Transaction } from '../model/types';
import { lastMonthKeys, monthKey } from '../model/dates';

/** Transactions that count as real economic activity (no internal transfers). */
export function realTransactions(txs: Transaction[]): Transaction[] {
  return txs.filter((t) => !t.isTransfer);
}

export interface MonthTotals {
  month: MonthKey;
  incomeCents: Cents;
  /** Real spending — excludes savings-group outflows when categories are given. */
  expenseCents: Cents;
  /** Outflows into savings-group categories (transfers to savings, pension…). */
  savingsCents: Cents;
  netCents: Cents;
}

/** Category ids whose outflows are "money kept", not spending. */
export function savingsCategoryIds(categories: Category[]): Set<string> {
  return new Set(categories.filter((c) => c.group === 'savings').map((c) => c.id));
}

export function monthlyTotals(txs: Transaction[], categories: Category[] = []): MonthTotals[] {
  const savings = savingsCategoryIds(categories);
  const map = new Map<MonthKey, MonthTotals>();
  for (const t of realTransactions(txs)) {
    const key = monthKey(t.date);
    const row = map.get(key) ?? { month: key, incomeCents: 0, expenseCents: 0, savingsCents: 0, netCents: 0 };
    if (t.amountCents > 0) row.incomeCents += t.amountCents;
    else if (t.categoryId && savings.has(t.categoryId)) row.savingsCents += -t.amountCents;
    else row.expenseCents += -t.amountCents;
    row.netCents = row.incomeCents - row.expenseCents - row.savingsCents;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** month → category → spend (positive cents). Income ignored. */
export function spendByCategoryByMonth(txs: Transaction[]): Map<MonthKey, Map<string, Cents>> {
  const out = new Map<MonthKey, Map<string, Cents>>();
  for (const t of realTransactions(txs)) {
    if (t.amountCents >= 0) continue;
    const mk = monthKey(t.date);
    const inner = out.get(mk) ?? new Map<string, Cents>();
    const cat = t.categoryId ?? 'uncategorized';
    inner.set(cat, (inner.get(cat) ?? 0) + -t.amountCents);
    out.set(mk, inner);
  }
  return out;
}

export function spendInMonth(txs: Transaction[], month: MonthKey, categoryId?: string): Cents {
  let sum = 0;
  for (const t of realTransactions(txs)) {
    if (t.amountCents >= 0 || monthKey(t.date) !== month) continue;
    if (categoryId && t.categoryId !== categoryId) continue;
    sum += -t.amountCents;
  }
  return sum;
}

/**
 * Average monthly spend for a category over the `months` full months before
 * (not including) the month of `asOf`. Months with zero spend count as zero
 * only if inside the observed data range.
 */
export function avgMonthlySpend(
  txs: Transaction[],
  categoryId: string | null,
  asOf: ISODate,
  months = 3,
): Cents {
  const keys = lastMonthKeys(asOf, months + 1).slice(0, months); // exclude current month
  const byMonth = spendByCategoryByMonth(txs);
  const firstDataMonth = firstMonthWithData(txs);
  const usable = firstDataMonth ? keys.filter((k) => k >= firstDataMonth) : [];
  if (usable.length === 0) return 0;
  let total = 0;
  for (const k of usable) {
    const inner = byMonth.get(k);
    if (!inner) continue;
    if (categoryId === null) for (const v of inner.values()) total += v;
    else total += inner.get(categoryId) ?? 0;
  }
  return Math.round(total / usable.length);
}

export function firstMonthWithData(txs: Transaction[]): MonthKey | null {
  let min: MonthKey | null = null;
  for (const t of txs) {
    const mk = monthKey(t.date);
    if (min === null || mk < min) min = mk;
  }
  return min;
}

/**
 * Average monthly *essential* spend (bills + essential categories + debt) over
 * the trailing window — the basis for emergency-fund sizing.
 */
export function avgMonthlyEssentialSpend(
  txs: Transaction[],
  categories: Category[],
  asOf: ISODate,
  months = 6,
): Cents {
  const essentialIds = new Set(
    categories.filter((c) => c.essential || c.group === 'bills' || c.group === 'debt').map((c) => c.id),
  );
  const keys = lastMonthKeys(asOf, months + 1).slice(0, months);
  const firstDataMonth = firstMonthWithData(txs);
  const usable = firstDataMonth ? keys.filter((k) => k >= firstDataMonth) : [];
  if (usable.length === 0) return 0;
  const byMonth = spendByCategoryByMonth(txs);
  let total = 0;
  for (const k of usable) {
    const inner = byMonth.get(k);
    if (!inner) continue;
    for (const [cat, v] of inner) if (essentialIds.has(cat)) total += v;
  }
  return Math.round(total / usable.length);
}

export interface MerchantStat {
  merchant: string;
  label: string;
  count: number;
  totalCents: Cents;
  avgCents: Cents;
  lastDate: ISODate;
  categoryId: string | null;
}

export function merchantStats(txs: Transaction[], since?: ISODate): MerchantStat[] {
  const map = new Map<string, MerchantStat>();
  for (const t of realTransactions(txs)) {
    if (t.amountCents >= 0) continue;
    if (since && t.date < since) continue;
    const stat = map.get(t.merchant) ?? {
      merchant: t.merchant,
      label: t.description,
      count: 0,
      totalCents: 0,
      avgCents: 0,
      lastDate: t.date,
      categoryId: t.categoryId,
    };
    stat.count++;
    stat.totalCents += -t.amountCents;
    if (t.date > stat.lastDate) stat.lastDate = t.date;
    map.set(t.merchant, stat);
  }
  for (const s of map.values()) s.avgCents = Math.round(s.totalCents / s.count);
  return [...map.values()].sort((a, b) => b.totalCents - a.totalCents);
}

/** Total balance across accounts from each account's most recent known balance. */
export function latestBalances(txs: Transaction[]): Map<string, Cents> {
  const out = new Map<string, Cents>();
  const seen = new Map<string, ISODate>();
  for (const t of txs) {
    if (t.balanceCents === null) continue;
    const prev = seen.get(t.accountId);
    if (!prev || t.date >= prev) {
      seen.set(t.accountId, t.date);
      out.set(t.accountId, t.balanceCents);
    }
  }
  return out;
}
