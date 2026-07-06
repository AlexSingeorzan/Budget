import { describe, expect, it } from 'vitest';
import { detectRecurring, monthlyEquivalent, subscriptionAudit } from './detect';
import type { Transaction } from '../model/types';

const TODAY = '2026-07-06';

function tx(date: string, description: string, amountCents: number, categoryId: string): Transaction {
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
    categorySource: 'rule',
    isTransfer: false,
    transferPairId: null,
    importedFrom: 'test',
    occurrence: 0,
  };
}

describe('detectRecurring', () => {
  it('finds a monthly subscription and predicts the next charge', () => {
    const txs = ['2026-03-02', '2026-04-02', '2026-05-02', '2026-06-02'].map((d) =>
      tx(d, 'SPOTIFY', -1199, 'subscriptions'),
    );
    const items = detectRecurring(txs, TODAY);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ cadence: 'monthly', isSubscription: true, active: true });
    expect(items[0].nextExpectedDate >= '2026-07-01').toBe(true);
  });

  it('detects salary as recurring income', () => {
    const txs = ['2026-03-25', '2026-04-25', '2026-05-25', '2026-06-25'].map((d) =>
      tx(d, 'JP MORGAN PAYROLL', 385_000, 'salary'),
    );
    const items = detectRecurring(txs, TODAY);
    expect(items).toHaveLength(1);
    expect(items[0].direction).toBe('in');
  });

  it('flags price creep', () => {
    const txs = [
      tx('2026-03-06', 'NETFLIX', -1599, 'subscriptions'),
      tx('2026-04-06', 'NETFLIX', -1599, 'subscriptions'),
      tx('2026-05-06', 'NETFLIX', -1799, 'subscriptions'),
      tx('2026-06-06', 'NETFLIX', -1799, 'subscriptions'),
    ];
    const items = detectRecurring(txs, TODAY);
    expect(items).toHaveLength(1);
    expect(items[0].priceChangePct).toBeGreaterThanOrEqual(12);
  });

  it('ignores irregular spending', () => {
    const txs = [
      tx('2026-03-01', 'RANDOM SHOP', -500, 'shopping'),
      tx('2026-03-04', 'RANDOM SHOP', -8_000, 'shopping'),
      tx('2026-05-28', 'RANDOM SHOP', -1_500, 'shopping'),
      tx('2026-06-02', 'RANDOM SHOP', -12_000, 'shopping'),
    ];
    expect(detectRecurring(txs, TODAY)).toHaveLength(0);
  });

  it('marks lapsed subscriptions inactive and excludes them from the audit', () => {
    const txs = ['2025-09-02', '2025-10-02', '2025-11-02', '2025-12-02'].map((d) =>
      tx(d, 'AUDIBLE', -999, 'subscriptions'),
    );
    const items = detectRecurring(txs, TODAY);
    expect(items[0].active).toBe(false);
    expect(subscriptionAudit(items).items).toHaveLength(0);
  });
});

describe('monthlyEquivalent', () => {
  it('normalises cadences to monthly cost', () => {
    const base = {
      merchant: 'x', label: 'x', categoryId: null, direction: 'out' as const,
      avgAmountCents: 1200, lastAmountCents: 1200, firstDate: '2026-01-01', lastDate: '2026-06-01',
      nextExpectedDate: '2026-07-01', occurrences: 6, isSubscription: true, priceChangePct: 0, active: true,
    };
    expect(monthlyEquivalent({ ...base, cadence: 'monthly' })).toBe(1200);
    expect(monthlyEquivalent({ ...base, cadence: 'weekly' })).toBe(5200);
    expect(monthlyEquivalent({ ...base, cadence: 'yearly' })).toBe(100);
  });
});
