import type { Category, Cents, ISODate, Transaction } from '../model/types';
import { fmt, fmtWhole } from '../model/money';
import { lastMonthKeys, monthKey, monthKeyToLabel } from '../model/dates';
import { avgMonthlySpend, realTransactions, spendByCategoryByMonth, spendInMonth } from '../analytics/aggregate';
import { monthlyEquivalent, subscriptionAudit, type RecurringItem } from '../recurring/detect';
import type { GoalPlan } from '../goals/engine';

export type InsightSeverity = 'good' | 'info' | 'warn' | 'action';

/** "APPLE.COM/BILL ICLOUD" → "Apple.com/bill Icloud" — statement text, made calm. */
export function prettyLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s/])(\w)/g, (_m, pre, ch) => pre + ch.toUpperCase());
}

export interface Insight {
  id: string;
  severity: InsightSeverity;
  icon: string;
  title: string;
  body: string;
  amountCents?: Cents;
}

export interface CoachContext {
  today: ISODate;
  transactions: Transaction[];
  categories: Category[];
  recurring: RecurringItem[];
  goalPlans: GoalPlan[];
  paydayDayOfMonth: number | null;
}

/** Generate the coach feed: concrete, quantified observations — advice, not charts. */
export function generateInsights(ctx: CoachContext): Insight[] {
  const insights: Insight[] = [
    ...spendVsNormal(ctx),
    ...categoryMovers(ctx),
    ...subscriptionInsights(ctx),
    ...paydayEffect(ctx),
    ...goalOpportunity(ctx),
    ...priceCreep(ctx),
  ];
  const order: Record<InsightSeverity, number> = { action: 0, warn: 1, good: 2, info: 3 };
  return insights.sort((a, b) => order[a.severity] - order[b.severity]);
}

function spendVsNormal(ctx: CoachContext): Insight[] {
  const thisMonth = monthKey(ctx.today);
  const spent = spendInMonth(ctx.transactions, thisMonth);
  const normal = avgMonthlySpend(ctx.transactions, null, ctx.today, 3);
  if (normal === 0 || spent === 0) return [];
  const dayOfMonth = Number(ctx.today.slice(8, 10));
  const expectedByNow = Math.round((normal * dayOfMonth) / 30.4);
  const diff = spent - expectedByNow;
  if (Math.abs(diff) < 5_000) return [];
  return [
    diff > 0
      ? {
          id: 'spend-vs-normal',
          severity: 'warn',
          icon: 'trend-up',
          title: `You've spent ${fmt(diff)} more than normal this month`,
          body: `By day ${dayOfMonth} you'd usually be at ${fmtWhole(expectedByNow)}; you're at ${fmtWhole(spent)}.`,
          amountCents: diff,
        }
      : {
          id: 'spend-vs-normal',
          severity: 'good',
          icon: 'trend-down',
          title: `You're ${fmt(-diff)} under your usual pace this month`,
          body: `By day ${dayOfMonth} you'd usually be at ${fmtWhole(expectedByNow)}; you're at ${fmtWhole(spent)}.`,
          amountCents: diff,
        },
  ];
}

function categoryMovers(ctx: CoachContext): Insight[] {
  const [prevKey, lastKey] = lastMonthKeys(ctx.today, 3).slice(0, 2);
  const byMonth = spendByCategoryByMonth(ctx.transactions);
  const prev = byMonth.get(prevKey);
  const last = byMonth.get(lastKey);
  if (!prev || !last) return [];
  const out: Insight[] = [];
  for (const cat of ctx.categories) {
    if (cat.group === 'income' || cat.group === 'system' || cat.archived) continue;
    const a = prev.get(cat.id) ?? 0;
    const b = last.get(cat.id) ?? 0;
    if (a < 3_000 && b < 3_000) continue;
    const pct = a > 0 ? Math.round(((b - a) / a) * 100) : 100;
    if (pct >= 25) {
      out.push({
        id: `mover-up-${cat.id}`,
        severity: 'warn',
        icon: cat.icon,
        title: `${cat.name} spending increased ${pct}%`,
        body: `${fmtWhole(a)} in ${monthKeyToLabel(prevKey)} → ${fmtWhole(b)} in ${monthKeyToLabel(lastKey)}.`,
        amountCents: b - a,
      });
    } else if (pct <= -15) {
      out.push({
        id: `mover-down-${cat.id}`,
        severity: 'good',
        icon: cat.icon,
        title: `${cat.name} spending has fallen ${-pct}%`,
        body: `${fmtWhole(a)} in ${monthKeyToLabel(prevKey)} → ${fmtWhole(b)} in ${monthKeyToLabel(lastKey)}. Keep it up.`,
        amountCents: b - a,
      });
    }
  }
  return out.sort((x, y) => Math.abs(y.amountCents ?? 0) - Math.abs(x.amountCents ?? 0)).slice(0, 4);
}

function subscriptionInsights(ctx: CoachContext): Insight[] {
  const { items, monthlyTotalCents } = subscriptionAudit(ctx.recurring);
  if (items.length === 0) return [];
  const out: Insight[] = [
    {
      id: 'subs-total',
      severity: 'info',
      icon: 'repeat',
      title: `Your subscriptions now total ${fmt(monthlyTotalCents)}/month`,
      body: `${items.length} active recurring services — ${fmtWhole(monthlyTotalCents * 12)} a year.`,
      amountCents: monthlyTotalCents,
    },
  ];
  // Cheapest two: the classic "cancel two you barely use" saving.
  if (items.length >= 3) {
    const cheapest = [...items].sort((a, b) => monthlyEquivalent(a) - monthlyEquivalent(b)).slice(0, 2);
    const yearly = cheapest.reduce((s, i) => s + monthlyEquivalent(i), 0) * 12;
    out.push({
      id: 'subs-cancel',
      severity: 'action',
      icon: 'scissors',
      title: `Cancelling two little-used subscriptions would save ${fmtWhole(yearly)}/year`,
      body: `${cheapest.map((c) => prettyLabel(c.label)).join(' and ')} are your smallest — if you're not using them, that's free money.`,
      amountCents: yearly,
    });
  }
  return out;
}

function paydayEffect(ctx: CoachContext): Insight[] {
  const payday = ctx.paydayDayOfMonth;
  if (!payday) return [];
  const discretionaryIds = new Set(ctx.categories.filter((c) => c.discretionary).map((c) => c.id));
  let inWindow = 0;
  let outWindow = 0;
  const months = new Set(lastMonthKeys(ctx.today, 4).slice(0, 3));
  for (const t of realTransactions(ctx.transactions)) {
    if (t.amountCents >= 0 || !t.categoryId || !discretionaryIds.has(t.categoryId)) continue;
    if (!months.has(monthKey(t.date))) continue;
    const day = Number(t.date.slice(8, 10));
    const dist = (day - payday + 31) % 31;
    if (dist <= 5) inWindow += -t.amountCents;
    else outWindow += -t.amountCents;
  }
  const total = inWindow + outWindow;
  if (total < 20_000) return [];
  const share = inWindow / total;
  if (share <= 0.35) return [];
  return [
    {
      id: 'payday-effect',
      severity: 'warn',
      icon: 'banknote',
      title: `You spend more right after payday`,
      body: `${Math.round(share * 100)}% of your fun spending happens in the 5 days after payday. Moving savings transfers to payday itself would remove the temptation.`,
    },
  ];
}

function goalOpportunity(ctx: CoachContext): Insight[] {
  // "You spent €1,200 eating out in six months — that would have funded Japan."
  const sixMonthsAgo = lastMonthKeys(ctx.today, 7)[0] + '-01';
  const candidates = ctx.categories.filter((c) => c.discretionary && !c.archived);
  let best: { cat: Category; total: Cents } | null = null;
  for (const cat of candidates) {
    let total = 0;
    for (const t of realTransactions(ctx.transactions)) {
      if (t.amountCents < 0 && t.categoryId === cat.id && t.date >= sixMonthsAgo) total += -t.amountCents;
    }
    if (!best || total > best.total) best = { cat, total };
  }
  if (!best || best.total < 30_000) return [];
  const fundable = ctx.goalPlans
    .filter((p) => !p.complete && p.remainingCents > 0 && p.remainingCents <= best!.total)
    .sort((a, b) => b.remainingCents - a.remainingCents)[0];
  return [
    {
      id: 'goal-opportunity',
      severity: 'action',
      icon: best.cat.icon,
      title: `${fmtWhole(best.total)} on ${best.cat.name.toLowerCase()} in the last six months`,
      body: fundable
        ? `That alone would have finished your ${fundable.goal.name} goal (${fmt(fundable.remainingCents)} to go).`
        : `That's ${fmtWhole(Math.round(best.total / 6))}/month that could be accelerating a goal.`,
      amountCents: best.total,
    },
  ];
}

function priceCreep(ctx: CoachContext): Insight[] {
  const crept = ctx.recurring.filter((r) => r.direction === 'out' && r.active && r.priceChangePct >= 10);
  return crept.slice(0, 3).map((r) => ({
    id: `creep-${r.merchant}`,
    severity: 'warn',
    icon: 'arrow-up-right',
    title: `${prettyLabel(r.label)} has quietly gone up ${r.priceChangePct}%`,
    body: `Was ${fmt(Math.round(r.avgAmountCents / (1 + r.priceChangePct / 100)))}, now ${fmt(r.lastAmountCents)} per ${r.cadence.replace('ly', '')}. Worth reviewing.`,
  }));
}
