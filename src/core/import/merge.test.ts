import { describe, expect, it } from 'vitest';
import { mergeTransactions } from './merge';
import type { RawTransaction } from './parse';
import type { Account } from '../model/types';

const boi: Account = { id: 'boi', name: 'BOI', institution: 'Bank of Ireland', kind: 'current', currency: 'EUR' };
const rev: Account = { id: 'rev', name: 'Revolut', institution: 'Revolut', kind: 'current', currency: 'EUR' };

const raw = (date: string, description: string, amountCents: number): RawTransaction => ({
  date, description, amountCents, balanceCents: null, currency: 'EUR',
});

describe('mergeTransactions', () => {
  it('drops duplicates when overlapping statements are re-uploaded', () => {
    const batch = [raw('2026-01-05', 'TESCO', -2000), raw('2026-01-06', 'SPOTIFY', -1199)];
    const first = mergeTransactions([], batch, boi, 'jan.pdf', []);
    expect(first.added).toBe(2);
    const second = mergeTransactions(first.transactions, batch, boi, 'jan-again.pdf', []);
    expect(second.added).toBe(0);
    expect(second.duplicates).toBe(2);
    expect(second.transactions).toHaveLength(2);
  });

  it('keeps genuine identical same-day transactions', () => {
    const batch = [raw('2026-01-05', 'STARBUCKS', -450), raw('2026-01-05', 'STARBUCKS', -450)];
    const result = mergeTransactions([], batch, rev, 'x.pdf', []);
    expect(result.added).toBe(2);
    // …and still dedupes on re-upload
    const again = mergeTransactions(result.transactions, batch, rev, 'y.pdf', []);
    expect(again.added).toBe(0);
  });

  it('detects internal transfers between accounts and excludes them from spending', () => {
    const out = mergeTransactions([], [raw('2026-01-26', 'Transfer to Revolut top up', -150_000)], boi, 'boi.pdf', []);
    const both = mergeTransactions(out.transactions, [raw('2026-01-26', 'Top-Up by *4412', 150_000)], rev, 'rev.pdf', []);
    expect(both.transfersDetected).toBe(1);
    expect(both.transactions.every((t) => t.isTransfer)).toBe(true);
    expect(both.transactions[0].transferPairId).toBe(both.transactions[1].id);
  });

  it('auto-categorises on import', () => {
    const result = mergeTransactions([], [raw('2026-01-05', 'LIDL DUBLIN', -3000)], rev, 'x.pdf', []);
    expect(result.transactions[0].categoryId).toBe('groceries');
    expect(result.transactions[0].categorySource).toBe('rule');
  });
});
