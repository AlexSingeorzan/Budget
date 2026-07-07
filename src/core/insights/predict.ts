import type { Category, Cents, ISODate, Transaction } from '../model/types';
import { fmt, fmtDate } from './format';
import { daysInMonth, lastMonthKeys, monthKey } from '../model/dates';
import { avgMonthlySpend, realTransactions, savingsCategoryIds } from '../analytics/aggregate';
import type { GoalPlan } from '../goals/engine';

export interface Prediction {
  id: string;
  icon: string;
  severity: 'good' | 'warn' | 'info';
  title: string;
  body: string;
}

export interface MonthProjection {
  spentSoFarCents: Cents;
  projectedCents: Cents;
  baselineCents: Cents;
  overUnderCents: Cents; // positive = over budget
  daysElapsed: number;
  daysInMonth: number;
}

/**
 * Project this month's total spend. Rather than extrapolating the daily pace
 * (which overweights rent and bills landing on the 1st), we take what's spent
 * so far and add what *historically* gets spent after this day of the month.
 * Savings-group outflows don't count as spending.
 */
export function projectMonth(
  transactions: Transaction[],
  categories: Category[],
  today: ISODate,
): MonthProjection | null {
  const savings = savingsCategoryIds(categories);
  const mk = monthKey(today);
  const daysElapsed = Number(today.slice(8, 10));
  const dim = daysInMonth(mk);
  const prevKeys = new Set(lastMonthKeys(today, 4).slice(0, 3));

  let spent = 0;
  const prevTotals = new Map<string, { total: number; afterToday: number }>();
  for (const t of realTransactions(transactions)) {
    if (t.amountCents >= 0) continue;
    if (t.categoryId && savings.has(t.categoryId)) continue;
    const key = monthKey(t.date);
    if (key === mk) {
      spent += -t.amountCents;
    } else if (prevKeys.has(key)) {
      const row = prevTotals.get(key) ?? { total: 0, afterToday: 0 };
      row.total += -t.amountCents;
      if (Number(t.date.slice(8, 10)) > daysElapsed) row.afterToday += -t.amountCents;
      prevTotals.set(key, row);
    }
  }
  if (prevTotals.size === 0 && spent === 0) return null;

  const months = [...prevTotals.values()];
  const baseline = months.length ? Math.round(months.reduce((s, m) => s + m.total, 0) / months.length) : 0;
  const avgRemaining = months.length ? Math.round(months.reduce((s, m) => s + m.afterToday, 0) / months.length) : 0;
  const projected = spent + avgRemaining;
  return {
    spentSoFarCents: spent,
    projectedCents: projected,
    baselineCents: baseline,
    overUnderCents: projected - baseline,
    daysElapsed,
    daysInMonth: dim,
  };
}

/** Days until this month's discretionary budget runs out at current pace. */
export function discretionaryRunway(
  transactions: Transaction[],
  categories: Category[],
  today: ISODate,
): { budgetCents: Cents; spentCents: Cents; daysLeft: number | null } | null {
  const ids = new Set(categories.filter((c) => c.discretionary && !c.archived).map((c) => c.id));
  const budgeted = categories
    .filter((c) => ids.has(c.id) && c.monthlyBudgetCents !== null)
    .reduce((s, c) => s + (c.monthlyBudgetCents ?? 0), 0);
  const budget = budgeted > 0 ? budgeted : sumDiscretionaryBaseline(transactions, categories, today);
  if (budget === 0) return null;
  const mk = monthKey(today);
  let spent = 0;
  for (const t of realTransactions(transactions)) {
    if (t.amountCents < 0 && monthKey(t.date) === mk && t.categoryId && ids.has(t.categoryId)) spent += -t.amountCents;
  }
  const daysElapsed = Math.max(1, Number(today.slice(8, 10)));
  const dailyPace = spent / daysElapsed;
  const remaining = budget - spent;
  const daysLeft = remaining <= 0 ? 0 : dailyPace <= 0 ? null : Math.floor(remaining / dailyPace);
  return { budgetCents: budget, spentCents: spent, daysLeft };
}

function sumDiscretionaryBaseline(transactions: Transaction[], categories: Category[], today: ISODate): Cents {
  return categories
    .filter((c) => c.discretionary && !c.archived)
    .reduce((s, c) => s + avgMonthlySpend(transactions, c.id, today, 3), 0);
}

/** The headline predictions for the dashboard and coach feed. */
export function generatePredictions(
  transactions: Transaction[],
  categories: Category[],
  goalPlans: GoalPlan[],
  today: ISODate,
): Prediction[] {
  const out: Prediction[] = [];

  const proj = projectMonth(transactions, categories, today);
  if (proj && Math.abs(proj.overUnderCents) >= 5_000 && proj.daysElapsed >= 5) {
    out.push(
      proj.overUnderCents > 0
        ? {
            id: 'month-projection',
            icon: 'eye',
            severity: 'warn',
            title: `At your current pace you'll finish this month ${fmt(proj.overUnderCents)} over budget`,
            body: `Projected ${fmt(proj.projectedCents)} against a normal month of ${fmt(proj.baselineCents)}.`,
          }
        : {
            id: 'month-projection',
            icon: 'eye',
            severity: 'good',
            title: `On pace to finish this month ${fmt(-proj.overUnderCents)} under budget`,
            body: `Projected ${fmt(proj.projectedCents)} against a normal month of ${fmt(proj.baselineCents)}.`,
          },
    );
  }

  const runway = discretionaryRunway(transactions, categories, today);
  if (runway && runway.daysLeft !== null) {
    const dim = daysInMonth(monthKey(today));
    const daysGone = Number(today.slice(8, 10));
    if (runway.daysLeft === 0) {
      out.push({
        id: 'runway',
        icon: 'fuel',
        severity: 'warn',
        title: `Discretionary budget for this month is fully spent`,
        body: `${fmt(runway.spentCents)} of ${fmt(runway.budgetCents)} used with ${dim - daysGone} days to go.`,
      });
    } else if (runway.daysLeft < dim - daysGone) {
      out.push({
        id: 'runway',
        icon: 'hourglass',
        severity: 'warn',
        title: `You'll run out of discretionary spending in ${runway.daysLeft} days`,
        body: `${fmt(runway.budgetCents - runway.spentCents)} left of ${fmt(runway.budgetCents)}, at your current daily pace.`,
      });
    }
  }

  for (const plan of goalPlans) {
    if (plan.complete || plan.goal.archived) continue;
    if (plan.onTrack === true && plan.goal.targetDate) {
      out.push({
        id: `goal-${plan.goal.id}`,
        icon: plan.goal.icon,
        severity: 'good',
        title: `You'll comfortably reach your ${plan.goal.name} goal`,
        body: `Forecast completion ${fmtDate(plan.forecastDate!)} — ahead of your ${fmtDate(plan.goal.targetDate)} deadline.`,
      });
    } else if (plan.onTrack === false && plan.forecastDate && plan.goal.targetDate) {
      const monthsLate = Math.max(1, Math.round((Date.parse(plan.forecastDate) - Date.parse(plan.goal.targetDate)) / (30.4 * 86_400_000)));
      out.push({
        id: `goal-${plan.goal.id}`,
        icon: plan.goal.icon,
        severity: 'warn',
        title: `You'll miss your ${plan.goal.name} goal by ${monthsLate} month${monthsLate > 1 ? 's' : ''}`,
        body: `At ${fmt(plan.plannedMonthlyCents)}/month you finish ${fmtDate(plan.forecastDate)}. You need ${fmt(plan.requiredMonthlyCents ?? 0)}/month to hit ${fmtDate(plan.goal.targetDate)}.`,
      });
    }
  }

  return out;
}
