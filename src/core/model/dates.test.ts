import { describe, expect, it } from 'vitest';
import { addMonths, lastMonthKeys, monthsUntil, parseStatementDate } from './dates';

describe('parseStatementDate', () => {
  it('parses statement formats', () => {
    expect(parseStatementDate('12 Mar 2025')).toBe('2025-03-12');
    expect(parseStatementDate('Mar 12, 2025')).toBe('2025-03-12');
    expect(parseStatementDate('12/03/2025')).toBe('2025-03-12');
    expect(parseStatementDate('2025-03-12')).toBe('2025-03-12');
    expect(parseStatementDate('1 Sept 2025')).toBe('2025-09-01');
  });
  it('rejects non-dates', () => {
    expect(parseStatementDate('hello')).toBeNull();
    expect(parseStatementDate('12 Xyz 2025')).toBeNull();
  });
});

describe('monthsUntil', () => {
  it('counts whole months', () => {
    expect(monthsUntil('2026-07-06', '2028-01-31')).toBe(18);
    expect(monthsUntil('2026-07-06', '2026-08-06')).toBe(1);
    expect(monthsUntil('2026-07-06', '2026-08-05')).toBe(0);
    expect(monthsUntil('2026-07-06', '2026-01-01')).toBe(0); // never negative
  });
});

describe('addMonths', () => {
  it('clamps end-of-month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-07-06', 6)).toBe('2027-01-06');
  });
});

describe('lastMonthKeys', () => {
  it('returns trailing months oldest first', () => {
    expect(lastMonthKeys('2026-07-06', 3)).toEqual(['2026-05', '2026-06', '2026-07']);
  });
});
