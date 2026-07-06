import type { Category, Cents, Goal, MonthKey, Transaction } from '../model/types';
import { goalBalanceCents } from '../model/types';
import { fmt, fmtWhole } from '../model/money';
import { monthKey, monthKeyToLabel } from '../model/dates';
import { realTransactions, savingsCategoryIds, spendByCategoryByMonth } from '../analytics/aggregate';
import { subscriptionAudit, type RecurringItem } from '../recurring/detect';
import type { GoalPlan } from '../goals/engine';

export interface CategoryLine {
  categoryId: string;
  name: string;
  icon: string;
  spentCents: Cents;
  prevCents: Cents;
  changePct: number | null;
}

export interface MonthlyReview {
  month: MonthKey;
  label: string;
  incomeCents: Cents;
  /** Spending, excluding transfers into savings-group categories. */
  expenseCents: Cents;
  /** Contributions into savings-group categories this month. */
  savedCents: Cents;
  netCents: Cents;
  /** Share of income not spent (savings transfers count as kept). */
  savingsRatePct: number | null;
  largestPurchase: { description: string; amountCents: Cents; date: string } | null;
  categoryLines: CategoryLine[];
  wins: string[];
  mistakes: string[];
  recommendations: string[];
  subscriptionMonthlyCents: Cents;
  goalProgress: Array<{ name: string; icon: string; contributedCents: Cents; pctComplete: number }>;
  goalsReached: string[];
  forecast: string;
}

export function buildMonthlyReview(
  month: MonthKey,
  transactions: Transaction[],
  categories: Category[],
  goals: Goal[],
  goalPlans: GoalPlan[],
  recurring: RecurringItem[],
): MonthlyReview {
  const txs = realTransactions(transactions).filter((t) => monthKey(t.date) === month);
  const prevMonth = prevKey(month);

  const savingsCats = savingsCategoryIds(categories);
  let income = 0;
  let expense = 0;
  let saved = 0;
  let largest: MonthlyReview['largestPurchase'] = null;
  for (const t of txs) {
    if (t.amountCents > 0) income += t.amountCents;
    else if (t.categoryId && savingsCats.has(t.categoryId)) saved += -t.amountCents;
    else {
      expense += -t.amountCents;
      if (!largest || -t.amountCents > largest.amountCents) {
        largest = { description: t.description, amountCents: -t.amountCents, date: t.date };
      }
    }
  }
  const kept = income - expense; // savings transfers + surplus
  const net = income - expense - saved;
  const savingsRate = income > 0 ? Math.round((kept / income) * 100) : null;

  const byMonth = spendByCategoryByMonth(transactions);
  const cur = byMonth.get(month) ?? new Map<string, Cents>();
  const prev = byMonth.get(prevMonth) ?? new Map<string, Cents>();
  const categoryLines: CategoryLine[] = categories
    .filter((c) => c.group !== 'income' && c.group !== 'system' && !c.archived)
    .map((c) => {
      const spent = cur.get(c.id) ?? 0;
      const before = prev.get(c.id) ?? 0;
      return {
        categoryId: c.id,
        name: c.name,
        icon: c.icon,
        spentCents: spent,
        prevCents: before,
        changePct: before > 0 ? Math.round(((spent - before) / before) * 100) : null,
      };
    })
    .filter((l) => l.spentCents > 0 || l.prevCents > 0)
    .sort((a, b) => b.spentCents - a.spentCents);

  const wins: string[] = [];
  const mistakes: string[] = [];
  for (const line of categoryLines) {
    if (line.changePct === null || line.prevCents < 2_000) continue;
    if (line.changePct <= -15) wins.push(`${line.icon} ${line.name} down ${-line.changePct}% (${fmtWhole(line.prevCents)} → ${fmtWhole(line.spentCents)}).`);
    if (line.changePct >= 25) mistakes.push(`${line.icon} ${line.name} up ${line.changePct}% (${fmtWhole(line.prevCents)} → ${fmtWhole(line.spentCents)}).`);
  }
  if (kept > 0) wins.unshift(`💶 Kept ${fmt(kept)} of your income — a ${savingsRate}% savings rate.`);
  if (kept < 0) mistakes.unshift(`💶 Spent ${fmt(-kept)} more than you earned this month.`);

  const goalProgress = goals
    .filter((g) => !g.archived)
    .map((g) => {
      const contributed = g.contributions
        .filter((c) => monthKey(c.date) === month)
        .reduce((s, c) => s + c.amountCents, 0);
      const plan = goalPlans.find((p) => p.goal.id === g.id);
      return { name: g.name, icon: g.icon, contributedCents: contributed, pctComplete: Math.round(plan?.pctComplete ?? 0) };
    })
    .filter((g) => g.contributedCents !== 0 || g.pctComplete > 0);

  const goalsReached = goals
    .filter((g) => !g.archived && goalBalanceCents(g) >= g.targetCents && g.targetCents > 0)
    .filter((g) => g.contributions.some((c) => monthKey(c.date) === month))
    .map((g) => `${g.icon} ${g.name}`);

  const { monthlyTotalCents } = subscriptionAudit(recurring);

  const recommendations: string[] = [];
  const worst = mistakes.length > 0 ? categoryLines.find((l) => (l.changePct ?? 0) >= 25) : undefined;
  if (worst) {
    recommendations.push(`Set a ${fmtWhole(Math.round((worst.prevCents * 1.1) / 500) * 500)} budget on ${worst.name} next month to pull it back to normal.`);
  }
  const behind = goalPlans.filter((p) => (p.deltaMonthlyCents ?? 0) > 500 && !p.complete);
  for (const p of behind.slice(0, 2)) {
    recommendations.push(`Increase ${p.goal.name} contributions to ${fmt(p.requiredMonthlyCents!)}/month to stay on schedule.`);
  }
  if (monthlyTotalCents > 5_000) {
    recommendations.push(`Audit your ${fmt(monthlyTotalCents)}/month of subscriptions — cancel anything you didn't use in ${monthKeyToLabel(month)}.`);
  }
  if (recommendations.length === 0 && net > 0) {
    recommendations.push(`Strong month. Consider moving the ${fmt(net)} surplus into your highest-priority goal.`);
  }

  const ahead = goalPlans.filter((p) => p.onTrack === true && !p.complete).length;
  const behindCount = behind.length;
  const forecast =
    behindCount === 0
      ? `All ${ahead > 0 ? ahead : ''} active goals are on track at current contribution rates.`.replace('  ', ' ')
      : `${ahead} goal${ahead === 1 ? '' : 's'} on track, ${behindCount} need${behindCount === 1 ? 's' : ''} higher contributions — see recommendations.`;

  return {
    month,
    label: monthKeyToLabel(month),
    incomeCents: income,
    expenseCents: expense,
    savedCents: saved,
    netCents: net,
    savingsRatePct: savingsRate,
    largestPurchase: largest,
    categoryLines,
    wins,
    mistakes,
    recommendations,
    subscriptionMonthlyCents: monthlyTotalCents,
    goalProgress,
    goalsReached,
    forecast,
  };
}

function prevKey(month: MonthKey): MonthKey {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}
