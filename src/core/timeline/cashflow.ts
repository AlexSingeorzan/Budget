import type { Category, Cents, Goal, ISODate, Transaction } from '../model/types';
import { addDays, diffDays } from '../model/dates';
import { latestBalances, savingsCategoryIds } from '../analytics/aggregate';
import type { RecurringItem } from '../recurring/detect';

export interface TimelineEvent {
  date: ISODate;
  label: string;
  icon: string;
  amountCents: Cents; // signed
  kind: 'income' | 'bill' | 'subscription' | 'saving' | 'other';
}

export interface TimelinePoint {
  date: ISODate;
  balanceCents: Cents;
}

export interface CashflowTimeline {
  startBalanceCents: Cents;
  events: TimelineEvent[];
  series: TimelinePoint[];
  lowest: TimelinePoint;
  highest: TimelinePoint;
  endBalanceCents: Cents;
  /** Single expected expenses over €200 in the window. */
  upcomingLarge: TimelineEvent[];
}

const CADENCE_DAYS: Record<RecurringItem['cadence'], number> = {
  weekly: 7,
  fortnightly: 14,
  monthly: 30,
  yearly: 365,
};

/**
 * Project the next `horizonDays` of cash flow — "Apple Calendar for money".
 * Recurring income/bills repeat from their next expected date; planned goal
 * contributions land on the 1st of each month; the balance curve starts from
 * the latest known statement balances.
 */
export function buildTimeline(
  transactions: Transaction[],
  recurring: RecurringItem[],
  goals: Goal[],
  categories: Category[],
  today: ISODate,
  horizonDays = 60,
): CashflowTimeline {
  const balances = latestBalances(transactions);
  let startBalance = 0;
  for (const v of balances.values()) startBalance += v;

  const end = addDays(today, horizonDays);
  const events: TimelineEvent[] = [];
  const savingsCats = savingsCategoryIds(categories);

  for (const item of recurring) {
    if (!item.active) continue;
    // Recurring transfers into savings are already represented by the goals'
    // planned contributions below — skip them to avoid double-counting.
    if (item.direction === 'out' && item.categoryId && savingsCats.has(item.categoryId)) continue;
    let next = item.nextExpectedDate;
    // If the next expected date already passed, roll forward.
    while (next < today) next = addDays(next, CADENCE_DAYS[item.cadence]);
    while (next <= end) {
      events.push({
        date: next,
        label: item.label,
        icon: item.direction === 'in' ? 'briefcase' : item.isSubscription ? 'repeat' : 'receipt',
        amountCents: item.direction === 'in' ? item.avgAmountCents : -item.avgAmountCents,
        kind: item.direction === 'in' ? 'income' : item.isSubscription ? 'subscription' : 'bill',
      });
      next = addDays(next, CADENCE_DAYS[item.cadence]);
    }
  }

  for (const goal of goals) {
    if (goal.archived || goal.plannedMonthlyCents <= 0) continue;
    let first = today.slice(0, 8) + '01';
    while (first < today) first = addDays(first.slice(0, 8) + '01', 32).slice(0, 8) + '01';
    for (let d = first; d <= end; d = addDays(d.slice(0, 8) + '01', 32).slice(0, 8) + '01') {
      events.push({
        date: d,
        label: `${goal.name} contribution`,
        icon: goal.icon,
        amountCents: -goal.plannedMonthlyCents,
        kind: 'saving',
      });
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date));

  const series: TimelinePoint[] = [];
  let balance = startBalance;
  let i = 0;
  for (let d = 0; d <= horizonDays; d++) {
    const date = addDays(today, d);
    while (i < events.length && events[i].date <= date) {
      balance += events[i].amountCents;
      i++;
    }
    series.push({ date, balanceCents: balance });
  }

  let lowest = series[0];
  let highest = series[0];
  for (const p of series) {
    if (p.balanceCents < lowest.balanceCents) lowest = p;
    if (p.balanceCents > highest.balanceCents) highest = p;
  }

  const upcomingLarge = events
    .filter((e) => e.amountCents <= -20_000 && e.kind !== 'saving' && diffDays(today, e.date) <= horizonDays)
    .slice(0, 6);

  return {
    startBalanceCents: startBalance,
    events,
    series,
    lowest,
    highest,
    endBalanceCents: series[series.length - 1].balanceCents,
    upcomingLarge,
  };
}
