import { describe, expect, it } from 'vitest';
import { parseStatementCSV, parseStatementText } from './parse';

describe('parseStatementText (Revolut current layout)', () => {
  const text = `Revolut Bank UAB
Account statement
EUR Statement generated on 1 Jul 2026
Date  Description  Money out  Money in  Balance
1 Jun 2026  Tesco Stores 5644  €23.50    €1,200.00
2 Jun 2026  Spotify  €11.99    €1,188.01
25 Jun 2026  JP Morgan Payroll    €3,850.00  €5,038.01
26 Jun 2026  To EUR Savings Vault  €800.00    €4,238.01`;

  it('detects revolut and parses out/in/balance rows', () => {
    const result = parseStatementText(text);
    expect(result.bank).toBe('Revolut');
    expect(result.transactions).toHaveLength(4);
    expect(result.transactions[0]).toMatchObject({ date: '2026-06-01', amountCents: -2350, balanceCents: 120000 });
    expect(result.transactions[2]).toMatchObject({ date: '2026-06-25', amountCents: 385000 });
  });
});

describe('parseStatementText (Bank of Ireland layout)', () => {
  const text = `Bank of Ireland
Statement of account
Date Details Withdrawn Lodged Balance
02/06/2026 RENT STANDING ORDER 1,400.00  2,100.55
25/06/2026 JP MORGAN PAYROLL  3,850.00 5,950.55`;

  it('detects BOI and parses dd/mm/yyyy rows', () => {
    const result = parseStatementText(text);
    expect(result.bank).toBe('Bank of Ireland');
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]).toMatchObject({ date: '2026-06-02', amountCents: -140000 });
  });
});

describe('parseStatementText (wrapped description lines)', () => {
  it('joins continuation lines until amounts appear', () => {
    const text = `Revolut Account statement Money out Money in
3 Jun 2026  DELIVEROO ORDER
SUSHI PLACE DUBLIN  €34.20    €900.00`;
    const result = parseStatementText(text);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].description).toContain('SUSHI');
    expect(result.transactions[0].amountCents).toBe(-3420);
  });
});

describe('parseStatementCSV', () => {
  it('parses a Revolut-style CSV', () => {
    const csv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-06-01 09:12:00,2026-06-01 09:12:00,Tesco,-23.50,0.00,EUR,COMPLETED,1200.00
TOPUP,Current,2026-06-26 10:00:00,2026-06-26 10:00:00,"Top-Up, by card",1500.00,0.00,EUR,COMPLETED,2700.00`;
    const result = parseStatementCSV(csv);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]).toMatchObject({ date: '2026-06-01', amountCents: -2350, description: 'Tesco' });
    expect(result.transactions[1].description).toContain('Top-Up');
  });

  it('parses debit/credit column CSVs', () => {
    const csv = `Date,Details,Debit,Credit,Balance
02/06/2026,RENT,1400.00,,2100.55
25/06/2026,SALARY,,3850.00,5950.55`;
    const result = parseStatementCSV(csv);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0].amountCents).toBe(-140000);
    expect(result.transactions[1].amountCents).toBe(385000);
  });
});
