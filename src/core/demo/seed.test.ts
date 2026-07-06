import { describe, expect, it } from 'vitest';
import { generateDemoData } from './seed';
import { detectRecurring, subscriptionAudit } from '../recurring/detect';
import { computeGoalPlan } from '../goals/engine';
import { generateInsights } from '../insights/coach';
import { detectLeaks } from '../insights/leaks';
import { generatePredictions, projectMonth } from '../insights/predict';
import { buildTimeline } from '../timeline/cashflow';
import { buildMonthlyReview } from '../review/monthly';
import { lastMonthKeys } from '../model/dates';

const TODAY = '2026-07-06';

describe('demo data end-to-end', () => {
  const data = generateDemoData(TODAY);
  const recurring = detectRecurring(data.transactions, TODAY);
  const plans = data.goals.map((g) =>
    computeGoalPlan(g, { today: TODAY, transactions: data.transactions, categories: data.categories }),
  );

  it('generates a year of categorised transactions', () => {
    expect(data.transactions.length).toBeGreaterThan(400);
    const uncategorised = data.transactions.filter((t) => !t.isTransfer && t.categoryId === 'uncategorized');
    expect(uncategorised.length / data.transactions.length).toBeLessThan(0.1);
  });

  it('detects the internal top-up transfers', () => {
    const transfers = data.transactions.filter((t) => t.isTransfer);
    expect(transfers.length).toBeGreaterThanOrEqual(20); // ~12 months × 2 sides
  });

  it('finds the salary and subscriptions as recurring', () => {
    expect(recurring.some((r) => r.direction === 'in' && r.cadence === 'monthly')).toBe(true);
    const { items, monthlyTotalCents } = subscriptionAudit(recurring);
    expect(items.length).toBeGreaterThanOrEqual(4);
    expect(monthlyTotalCents).toBeGreaterThan(5_000);
  });

  it('produces goal plans with sensible numbers', () => {
    const mortgage = plans.find((p) => p.goal.id === 'mortgage-saver')!;
    expect(mortgage.requiredMonthlyCents).toBeGreaterThan(0);
    expect(mortgage.pctComplete).toBeGreaterThan(40);
    const ef = plans.find((p) => p.goal.id === 'emergency-fund')!;
    expect(ef.effectiveTargetCents).toBeGreaterThan(500_000); // sized from real essential spend
  });

  it('generates coach insights, leaks and predictions', () => {
    const insights = generateInsights({
      today: TODAY,
      transactions: data.transactions,
      categories: data.categories,
      recurring,
      goalPlans: plans,
      paydayDayOfMonth: 25,
    });
    expect(insights.length).toBeGreaterThanOrEqual(3);

    const leaks = detectLeaks(data.transactions, data.categories, TODAY);
    expect(leaks.length).toBeGreaterThanOrEqual(2);

    expect(projectMonth(data.transactions, data.categories, TODAY)).not.toBeNull();
    const predictions = generatePredictions(data.transactions, data.categories, plans, TODAY);
    expect(predictions.length).toBeGreaterThanOrEqual(1);
  });

  it('builds a cash-flow timeline with projected balances', () => {
    const tl = buildTimeline(data.transactions, recurring, data.goals, data.categories, TODAY, 60);
    expect(tl.series).toHaveLength(61);
    expect(tl.events.length).toBeGreaterThan(5);
    expect(tl.lowest.balanceCents).toBeLessThanOrEqual(tl.highest.balanceCents);
  });

  it('builds a monthly review for the last full month', () => {
    const lastFull = lastMonthKeys(TODAY, 2)[0];
    const review = buildMonthlyReview(lastFull, data.transactions, data.categories, data.goals, plans, recurring);
    expect(review.incomeCents).toBeGreaterThan(0);
    expect(review.expenseCents).toBeGreaterThan(0);
    expect(review.largestPurchase).not.toBeNull();
    expect(review.categoryLines.length).toBeGreaterThan(5);
    expect(review.recommendations.length).toBeGreaterThan(0);
  });
});
