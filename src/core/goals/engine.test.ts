import { describe, expect, it } from 'vitest';
import { computeGoalPlan } from './engine';
import type { Goal } from '../model/types';
import { DEFAULT_CATEGORIES } from '../categorize/seeds';

const TODAY = '2026-07-06';

const goal = (over: Partial<Goal>): Goal => ({
  id: 'g',
  name: 'Test',
  icon: 'target',
  kind: 'fixed',
  targetCents: 0,
  emergencyMonths: 6,
  startingCents: 0,
  contributions: [],
  targetDate: null,
  plannedMonthlyCents: 0,
  priority: 2,
  essential: false,
  inflationRatePct: 0,
  notes: '',
  archived: false,
  createdAt: TODAY,
  ...over,
});

const ctx = { today: TODAY, transactions: [], categories: DEFAULT_CATEGORIES };

describe('computeGoalPlan — the Mortgage Saver example from the brief', () => {
  it('computes the required monthly saving', () => {
    // €38,500 saved, €75,000 target, Jan 2028 → 18 months → €2,028/month
    const plan = computeGoalPlan(
      goal({ targetCents: 7_500_000, startingCents: 3_850_000, targetDate: '2028-01-31', plannedMonthlyCents: 202_800 }),
      ctx,
    );
    expect(plan.monthsRemaining).toBe(18);
    expect(plan.requiredMonthlyCents).toBe(Math.ceil(3_650_000 / 18));
    expect(plan.pctComplete).toBeCloseTo(51.3, 0);
    expect(plan.onTrack).toBe(true);
  });

  it('re-plans upward when contributions are missed', () => {
    const base = goal({ targetCents: 7_500_000, startingCents: 3_850_000, targetDate: '2028-01-31', plannedMonthlyCents: 190_000 });
    const plan = computeGoalPlan(base, ctx);
    expect(plan.deltaMonthlyCents).toBeGreaterThan(0);
    expect(plan.statusMessage).toContain('You now need');
  });

  it('re-plans downward after a lump sum (bonus)', () => {
    const withBonus = goal({
      targetCents: 7_500_000,
      startingCents: 3_850_000,
      targetDate: '2028-01-31',
      plannedMonthlyCents: 210_000,
      contributions: [{ date: TODAY, amountCents: 500_000, note: 'bonus' }],
    });
    const plan = computeGoalPlan(withBonus, ctx);
    expect(plan.currentCents).toBe(4_350_000);
    expect(plan.deltaMonthlyCents).toBeLessThan(0);
    expect(plan.statusMessage).toContain('reduce monthly saving');
  });
});

describe('computeGoalPlan — rate breakdowns (Rolex example)', () => {
  it('produces month/week/day amounts', () => {
    // €12,000 by ~20 months away → ~€600/month
    const plan = computeGoalPlan(goal({ targetCents: 1_200_000, targetDate: '2028-03-01' }), ctx);
    expect(plan.requiredMonthlyCents).toBe(Math.ceil(1_200_000 / 19));
    expect(plan.requiredWeeklyCents).toBe(Math.ceil((plan.requiredMonthlyCents! * 12) / 52));
    expect(plan.requiredDailyCents).toBe(Math.ceil((plan.requiredMonthlyCents! * 12) / 365));
  });

  it('applies inflation to the target', () => {
    const flat = computeGoalPlan(goal({ targetCents: 1_200_000, targetDate: '2028-07-06' }), ctx);
    const inflated = computeGoalPlan(goal({ targetCents: 1_200_000, targetDate: '2028-07-06', inflationRatePct: 5 }), ctx);
    expect(inflated.effectiveTargetCents).toBeGreaterThan(flat.effectiveTargetCents);
    expect(inflated.effectiveTargetCents).toBe(Math.round(1_200_000 * Math.pow(1.05, 2)));
  });
});

describe('computeGoalPlan — emergency fund', () => {
  it('sizes the target from actual essential spending', () => {
    // Two months of €2,000 essential spend → 6-month fund = €12,000
    const txs = ['2026-05', '2026-06'].flatMap((m) => [
      tx(`${m}-01`, 'RENT', -140_000, 'rent-mortgage'),
      tx(`${m}-10`, 'TESCO', -60_000, 'groceries'),
    ]);
    const plan = computeGoalPlan(goal({ kind: 'emergencyFund', emergencyMonths: 6, targetCents: 1 }), {
      ...ctx,
      transactions: txs,
    });
    expect(plan.effectiveTargetCents).toBe(1_200_000);
  });

  it('falls back to the stored target with no history', () => {
    const plan = computeGoalPlan(goal({ kind: 'emergencyFund', targetCents: 1_500_000 }), ctx);
    expect(plan.effectiveTargetCents).toBe(1_500_000);
  });
});

describe('computeGoalPlan — forecasting', () => {
  it('forecasts completion date and detects missing the deadline', () => {
    const plan = computeGoalPlan(
      goal({ targetCents: 1_200_000, targetDate: '2027-01-06', plannedMonthlyCents: 100_000 }),
      ctx,
    );
    expect(plan.forecastDate).toBe('2027-07-06'); // 12 months at €1,000
    expect(plan.onTrack).toBe(false);
  });
});

function tx(date: string, description: string, amountCents: number, categoryId: string) {
  return {
    id: `${date}-${description}-${amountCents}`,
    accountId: 'a',
    date,
    description,
    merchant: description.toLowerCase(),
    amountCents,
    currency: 'EUR',
    balanceCents: null,
    categoryId,
    categorySource: 'manual' as const,
    isTransfer: false,
    transferPairId: null,
    importedFrom: 'test',
    occurrence: 0,
  };
}
