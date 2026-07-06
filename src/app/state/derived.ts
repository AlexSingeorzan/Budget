import { useMemo } from 'react';
import { useStore } from './store';
import { todayISO } from '@core/model/dates';
import { detectRecurring, subscriptionAudit, type RecurringItem } from '@core/recurring/detect';
import { computeGoalPlan, rankGoalPlans, type GoalPlan } from '@core/goals/engine';
import { generateInsights, type Insight } from '@core/insights/coach';
import { detectLeaks, type Leak } from '@core/insights/leaks';
import { generatePredictions, projectMonth, type MonthProjection, type Prediction } from '@core/insights/predict';
import { buildTimeline, type CashflowTimeline } from '@core/timeline/cashflow';
import { latestBalances, monthlyTotals, type MonthTotals } from '@core/analytics/aggregate';
import type { AppData } from '@core/model/types';

export interface Derived {
  today: string;
  data: AppData;
  isDemo: boolean;
  recurring: RecurringItem[];
  subscriptions: { items: RecurringItem[]; monthlyTotalCents: number };
  goalPlans: GoalPlan[];
  insights: Insight[];
  leaks: Leak[];
  predictions: Prediction[];
  timeline: CashflowTimeline;
  months: MonthTotals[];
  monthProjection: MonthProjection | null;
  totalBalanceCents: number;
}

/** One memoised computation of every engine, shared by all views. */
export function useDerived(): Derived {
  const { data, ui } = useStore();
  return useMemo(() => {
    const today = todayISO();
    const recurring = detectRecurring(data.transactions, today);
    const activeGoals = data.goals.filter((g) => !g.archived);
    const goalPlans = rankGoalPlans(
      activeGoals.map((g) => computeGoalPlan(g, { today, transactions: data.transactions, categories: data.categories })),
    );
    const insights = generateInsights({
      today,
      transactions: data.transactions,
      categories: data.categories,
      recurring,
      goalPlans,
      paydayDayOfMonth: data.settings.paydayDayOfMonth,
    });
    const leaks = detectLeaks(data.transactions, data.categories, today);
    const predictions = generatePredictions(data.transactions, data.categories, goalPlans, today);
    const timeline = buildTimeline(data.transactions, recurring, activeGoals, data.categories, today, 60);
    const months = monthlyTotals(data.transactions, data.categories);
    let totalBalanceCents = 0;
    for (const v of latestBalances(data.transactions).values()) totalBalanceCents += v;
    return {
      today,
      data,
      isDemo: ui.isDemo,
      recurring,
      subscriptions: subscriptionAudit(recurring),
      goalPlans,
      insights,
      leaks,
      predictions,
      timeline,
      months,
      monthProjection: projectMonth(data.transactions, data.categories, today),
      totalBalanceCents,
    };
  }, [data, ui.isDemo]);
}

export function categoryById(data: AppData, id: string | null) {
  return data.categories.find((c) => c.id === id);
}
