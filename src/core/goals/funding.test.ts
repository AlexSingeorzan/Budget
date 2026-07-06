import { describe, expect, it } from 'vitest';
import { suggestFunding } from './funding';
import { DEFAULT_CATEGORIES } from '../categorize/seeds';
import type { Transaction } from '../model/types';

const TODAY = '2026-07-06';

function tx(date: string, amountCents: number, categoryId: string): Transaction {
  return {
    id: `${date}-${categoryId}-${amountCents}-${Math.random()}`,
    accountId: 'a',
    date,
    description: categoryId,
    merchant: categoryId,
    amountCents,
    currency: 'EUR',
    balanceCents: null,
    categoryId,
    categorySource: 'manual',
    isTransfer: false,
    transferPairId: null,
    importedFrom: 'test',
    occurrence: 0,
  };
}

/** Three prior months of the brief's spending pattern: €220 takeaway, €90 coffee, €160 shopping. */
const history: Transaction[] = ['2026-04', '2026-05', '2026-06'].flatMap((m) => [
  tx(`${m}-05`, -22_000, 'takeaway'),
  tx(`${m}-12`, -9_000, 'coffee'),
  tx(`${m}-20`, -16_000, 'shopping'),
]);

describe('suggestFunding — the Rolex example', () => {
  it('funds a goal entirely from discretionary cuts when possible', () => {
    // €120/month needed against €470/month discretionary → ~26% cut
    const plan = suggestFunding(12_000, history, DEFAULT_CATEGORIES, TODAY);
    expect(plan.fullyFunded).toBe(true);
    expect(plan.uniformCutPct).toBeLessThanOrEqual(30);
    expect(plan.coveredCents).toBeGreaterThanOrEqual(12_000);
    expect(plan.cuts.length).toBeGreaterThan(0);
    expect(plan.narrative[0]).toContain('without reducing any existing savings goals');
  });

  it('caps cuts at 30% and reports the shortfall honestly', () => {
    const plan = suggestFunding(50_000, history, DEFAULT_CATEGORIES, TODAY);
    expect(plan.fullyFunded).toBe(false);
    expect(plan.uniformCutPct).toBe(30);
    expect(plan.shortfallCents).toBeGreaterThan(0);
    expect(plan.narrative[0]).toContain('short');
  });

  it('handles no history gracefully', () => {
    const plan = suggestFunding(10_000, [], DEFAULT_CATEGORIES, TODAY);
    expect(plan.fullyFunded).toBe(false);
    expect(plan.cuts).toHaveLength(0);
  });
});
