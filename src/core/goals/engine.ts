import type { Category, Cents, Goal, ISODate, Transaction } from '../model/types';
import { goalBalanceCents } from '../model/types';
import { addMonths, monthsUntil } from '../model/dates';
import { fmt, fmtWhole } from '../model/money';
import { avgMonthlyEssentialSpend } from '../analytics/aggregate';

export interface GoalPlan {
  goal: Goal;
  currentCents: Cents;
  /** Inflation-adjusted target (fixed goals) or computed target (emergency fund). */
  effectiveTargetCents: Cents;
  remainingCents: Cents;
  pctComplete: number; // 0..100
  monthsRemaining: number | null;
  requiredMonthlyCents: Cents | null;
  requiredWeeklyCents: Cents | null;
  requiredDailyCents: Cents | null;
  plannedMonthlyCents: Cents;
  /** When the goal completes at the planned contribution rate. */
  forecastDate: ISODate | null;
  onTrack: boolean | null;
  /** required − planned. Positive = shortfall, negative = headroom. */
  deltaMonthlyCents: Cents | null;
  complete: boolean;
  statusMessage: string;
}

export interface GoalContext {
  today: ISODate;
  transactions: Transaction[];
  categories: Category[];
}

export function computeGoalPlan(goal: Goal, ctx: GoalContext): GoalPlan {
  const currentCents = goalBalanceCents(goal);

  let effectiveTargetCents: Cents;
  if (goal.kind === 'emergencyFund') {
    const monthlyEssential = avgMonthlyEssentialSpend(ctx.transactions, ctx.categories, ctx.today, 6);
    // Fall back to the stored target until there's transaction history to size from.
    effectiveTargetCents = monthlyEssential > 0 ? monthlyEssential * goal.emergencyMonths : goal.targetCents;
  } else {
    effectiveTargetCents = goal.targetCents;
    if (goal.inflationRatePct > 0 && goal.targetDate) {
      const years = monthsUntil(ctx.today, goal.targetDate) / 12;
      effectiveTargetCents = Math.round(goal.targetCents * Math.pow(1 + goal.inflationRatePct / 100, years));
    }
  }

  const remainingCents = Math.max(0, effectiveTargetCents - currentCents);
  const pctComplete = effectiveTargetCents > 0 ? Math.min(100, (currentCents / effectiveTargetCents) * 100) : 100;
  const complete = remainingCents === 0;

  const monthsRemaining = goal.targetDate ? Math.max(1, monthsUntil(ctx.today, goal.targetDate)) : null;
  const pastDeadline = goal.targetDate !== null && monthsUntil(ctx.today, goal.targetDate) === 0 && !complete;
  const requiredMonthlyCents = monthsRemaining !== null && !complete ? Math.ceil(remainingCents / monthsRemaining) : null;
  const requiredWeeklyCents = requiredMonthlyCents !== null ? Math.ceil((requiredMonthlyCents * 12) / 52) : null;
  const requiredDailyCents = requiredMonthlyCents !== null ? Math.ceil((requiredMonthlyCents * 12) / 365) : null;

  let forecastDate: ISODate | null = null;
  if (!complete && goal.plannedMonthlyCents > 0) {
    forecastDate = addMonths(ctx.today, Math.ceil(remainingCents / goal.plannedMonthlyCents));
  }
  const onTrack =
    complete ? true : goal.targetDate && forecastDate ? forecastDate <= goal.targetDate : null;
  const deltaMonthlyCents = requiredMonthlyCents !== null ? requiredMonthlyCents - goal.plannedMonthlyCents : null;

  return {
    goal,
    currentCents,
    effectiveTargetCents,
    remainingCents,
    pctComplete,
    monthsRemaining,
    requiredMonthlyCents,
    requiredWeeklyCents,
    requiredDailyCents,
    plannedMonthlyCents: goal.plannedMonthlyCents,
    forecastDate,
    onTrack,
    deltaMonthlyCents,
    complete,
    statusMessage: statusMessage({
      complete,
      pastDeadline,
      requiredMonthlyCents,
      deltaMonthlyCents,
      plannedMonthlyCents: goal.plannedMonthlyCents,
      remainingCents,
    }),
  };
}

function statusMessage(p: {
  complete: boolean;
  pastDeadline: boolean;
  requiredMonthlyCents: Cents | null;
  deltaMonthlyCents: Cents | null;
  plannedMonthlyCents: Cents;
  remainingCents: Cents;
}): string {
  if (p.complete) return 'Goal reached. 🎉';
  if (p.pastDeadline) return `Deadline passed with ${fmt(p.remainingCents)} still to save — set a new target date.`;
  if (p.requiredMonthlyCents === null) {
    return p.plannedMonthlyCents > 0
      ? `No deadline set — at ${fmt(p.plannedMonthlyCents)}/month you'll get there steadily.`
      : 'Set a target date or a monthly contribution to get a plan.';
  }
  if (p.deltaMonthlyCents === null || p.plannedMonthlyCents === 0) {
    return `You need to save ${fmt(p.requiredMonthlyCents)}/month.`;
  }
  if (p.deltaMonthlyCents > 500) {
    return `You now need ${fmt(p.requiredMonthlyCents)}/month — ${fmt(p.deltaMonthlyCents)} more than planned.`;
  }
  if (p.deltaMonthlyCents < -500) {
    return `You're ahead — you can reduce monthly saving by ${fmt(-p.deltaMonthlyCents)}.`;
  }
  return `On plan at ${fmt(p.plannedMonthlyCents)}/month.`;
}

/** Rank active goal plans: shortfalls first (by priority), then by % complete. */
export function rankGoalPlans(plans: GoalPlan[]): GoalPlan[] {
  return [...plans].sort((a, b) => {
    if (a.complete !== b.complete) return a.complete ? 1 : -1;
    const aBehind = (a.deltaMonthlyCents ?? 0) > 500 ? 1 : 0;
    const bBehind = (b.deltaMonthlyCents ?? 0) > 500 ? 1 : 0;
    if (aBehind !== bBehind) return bBehind - aBehind;
    if (a.goal.priority !== b.goal.priority) return a.goal.priority - b.goal.priority;
    return b.pctComplete - a.pctComplete;
  });
}

/** Total planned monthly savings across active goals. */
export function totalPlannedMonthly(goals: Goal[]): Cents {
  return goals.filter((g) => !g.archived).reduce((s, g) => s + g.plannedMonthlyCents, 0);
}

export function describeGoalAmounts(plan: GoalPlan): string | null {
  if (plan.requiredMonthlyCents === null) return null;
  return `${fmtWhole(plan.requiredMonthlyCents)}/month · ${fmtWhole(plan.requiredWeeklyCents!)}/week · ${fmt(plan.requiredDailyCents!)}/day`;
}
