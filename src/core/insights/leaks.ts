import type { Category, Cents, ISODate, Transaction } from '../model/types';
import { fmt, fmtWhole } from '../model/money';
import { addMonths } from '../model/dates';
import { realTransactions } from '../analytics/aggregate';

export interface Leak {
  id: string;
  icon: string;
  title: string;
  body: string;
  /** Estimated annualised cost of the leak. */
  yearlyCostCents: Cents;
  transactionIds: string[];
}

/**
 * Spending-leak detection over the trailing 90 days: micro purchases, habitual
 * coffee/takeaway, repeated Amazon orders, cash withdrawals, P2P transfers and
 * impulse-cluster days. Sorted by annualised cost so the biggest leak is first.
 */
export function detectLeaks(transactions: Transaction[], categories: Category[], today: ISODate): Leak[] {
  const since = addMonths(today, -3);
  const txs = realTransactions(transactions).filter((t) => t.amountCents < 0 && t.date >= since);
  const leaks: Leak[] = [];
  const annualise = (cents90d: number) => Math.round((cents90d / 90) * 365);

  // 1. Micro purchases (< €5)
  const micro = txs.filter((t) => -t.amountCents < 500);
  if (micro.length >= 15) {
    const total = sum(micro);
    leaks.push({
      id: 'micro',
      icon: 'coins',
      title: `${micro.length} tiny card taps under €5`,
      body: `They feel like nothing, but they added up to ${fmt(total)} in 90 days — about ${fmtWhole(annualise(total))}/year.`,
      yearlyCostCents: annualise(total),
      transactionIds: micro.map((t) => t.id),
    });
  }

  // 2. Habit categories: coffee & takeaway frequency
  for (const [catId, label, icon, threshold] of [
    ['coffee', 'coffee runs', 'coffee', 20],
    ['takeaway', 'takeaway orders', 'scooter', 10],
  ] as const) {
    const hits = txs.filter((t) => t.categoryId === catId);
    if (hits.length >= threshold) {
      const total = sum(hits);
      leaks.push({
        id: `habit-${catId}`,
        icon,
        title: `${hits.length} ${label} in 90 days`,
        body: `${fmt(total)} spent — roughly ${fmtWhole(annualise(total))}/year. Halving it funds ${fmtWhole(Math.round(annualise(total) / 2))} of goals.`,
        yearlyCostCents: annualise(total),
        transactionIds: hits.map((t) => t.id),
      });
    }
  }

  // 3. Repeated same-merchant shopping (e.g. Amazon)
  const byMerchant = new Map<string, Transaction[]>();
  for (const t of txs) {
    const cat = categories.find((c) => c.id === t.categoryId);
    if (!cat?.discretionary) continue;
    const list = byMerchant.get(t.merchant) ?? [];
    list.push(t);
    byMerchant.set(t.merchant, list);
  }
  for (const [, list] of byMerchant) {
    if (list.length >= 8 && list[0].categoryId === 'shopping') {
      const total = sum(list);
      leaks.push({
        id: `repeat-${list[0].merchant}`,
        icon: 'box',
        title: `${list.length} separate ${list[0].description.split(' ')[0]} orders`,
        body: `${fmt(total)} across 90 days. Batching into a monthly order usually cuts impulse add-ons.`,
        yearlyCostCents: annualise(total),
        transactionIds: list.map((t) => t.id),
      });
    }
  }

  // 4. Cash withdrawals — untracked money
  const cash = txs.filter((t) => t.categoryId === 'cash');
  if (cash.length >= 3) {
    const total = sum(cash);
    leaks.push({
      id: 'cash',
      icon: 'banknote',
      title: `${fmt(total)} withdrawn as cash`,
      body: `Cash is invisible to your budget — ${cash.length} withdrawals in 90 days that can't be categorised.`,
      yearlyCostCents: annualise(total),
      transactionIds: cash.map((t) => t.id),
    });
  }

  // 5. P2P transfers to people
  const p2p = txs.filter((t) => /^to [a-z]+( [a-z]+)?$/i.test(t.description.trim()) && !t.isTransfer);
  if (p2p.length >= 4) {
    const total = sum(p2p);
    leaks.push({
      id: 'p2p',
      icon: 'users',
      title: `${fmt(total)} sent to friends & family`,
      body: `${p2p.length} personal transfers in 90 days. Worth checking these are being paid back or intentional.`,
      yearlyCostCents: annualise(total),
      transactionIds: p2p.map((t) => t.id),
    });
  }

  // 6. Impulse clusters: 4+ discretionary purchases on one day
  const discretionaryIds = new Set(categories.filter((c) => c.discretionary).map((c) => c.id));
  const byDay = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (!t.categoryId || !discretionaryIds.has(t.categoryId)) continue;
    const list = byDay.get(t.date) ?? [];
    list.push(t);
    byDay.set(t.date, list);
  }
  const clusterDays = [...byDay.entries()].filter(([, list]) => list.length >= 4);
  if (clusterDays.length >= 3) {
    const all = clusterDays.flatMap(([, list]) => list);
    const total = sum(all);
    leaks.push({
      id: 'impulse',
      icon: 'target',
      title: `${clusterDays.length} impulse-spending days detected`,
      body: `Days with 4+ fun purchases totalled ${fmt(total)}. These cluster days drive overspending more than any single habit.`,
      yearlyCostCents: annualise(total),
      transactionIds: all.map((t) => t.id),
    });
  }

  return leaks.sort((a, b) => b.yearlyCostCents - a.yearlyCostCents);
}

function sum(txs: Transaction[]): Cents {
  return txs.reduce((s, t) => s + -t.amountCents, 0);
}
