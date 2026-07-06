import { describe, expect, it } from 'vitest';
import { categorize, learnCorrection, normalizeMerchant } from './engine';

describe('normalizeMerchant', () => {
  it('strips noise from statement descriptions', () => {
    expect(normalizeMerchant('TESCO STORES 5644 DUBLIN IE')).toBe('tesco stores');
    expect(normalizeMerchant('STARBUCKS GRAFTON ST')).toBe('starbucks grafton st');
  });
});

describe('categorize', () => {
  const tx = (description: string, amountCents = -1000) => ({
    description,
    merchant: normalizeMerchant(description),
    amountCents,
  });

  it('matches the seed rules from the brief', () => {
    expect(categorize(tx('TESCO STORES 5644'), []).categoryId).toBe('groceries');
    expect(categorize(tx('LIDL DUBLIN'), []).categoryId).toBe('groceries');
    expect(categorize(tx('DUNNES STORES CORNELSCOURT'), []).categoryId).toBe('groceries');
    expect(categorize(tx('CIRCLE K SANTRY'), []).categoryId).toBe('fuel');
    expect(categorize(tx('MAXOL BALLYMUN'), []).categoryId).toBe('fuel');
    expect(categorize(tx('STARBUCKS GRAFTON'), []).categoryId).toBe('coffee');
    expect(categorize(tx('MCDONALDS 4471'), []).categoryId).toBe('eating-out');
    expect(categorize(tx('JP MORGAN PAYROLL', 385_000), []).categoryId).toBe('salary');
    expect(categorize(tx('SPOTIFY P2E4A7'), []).categoryId).toBe('subscriptions');
    expect(categorize(tx('BOI SAVINGS TRANSFER'), []).categoryId).toBe('savings-transfer');
  });

  it('learned rules beat seed rules', () => {
    const merchant = normalizeMerchant('STARBUCKS GRAFTON');
    const learned = learnCorrection([], merchant, 'date-nights', '2026-07-06');
    expect(categorize(tx('STARBUCKS GRAFTON'), learned)).toEqual({
      categoryId: 'date-nights',
      source: 'learned',
    });
  });

  it('unknown outgoing → uncategorized; unknown income → other-income', () => {
    expect(categorize(tx('XYZZY WIDGETS'), []).categoryId).toBe('uncategorized');
    expect(categorize(tx('XYZZY REFUND', 5_000), []).categoryId).toBe('other-income');
  });
});
