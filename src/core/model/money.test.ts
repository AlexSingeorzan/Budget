import { describe, expect, it } from 'vitest';
import { fmt, parseAmountCents } from './money';

describe('parseAmountCents', () => {
  it('parses plain and formatted amounts', () => {
    expect(parseAmountCents('1,234.56')).toBe(123456);
    expect(parseAmountCents('€12.00')).toBe(1200);
    expect(parseAmountCents('12')).toBe(1200);
    expect(parseAmountCents('0.99')).toBe(99);
  });
  it('parses negatives in all statement styles', () => {
    expect(parseAmountCents('-€5.00')).toBe(-500);
    expect(parseAmountCents('12.00-')).toBe(-1200);
    expect(parseAmountCents('(45.10)')).toBe(-4510);
    expect(parseAmountCents('−3.50')).toBe(-350);
  });
  it('parses continental format', () => {
    expect(parseAmountCents('1.234,56')).toBe(123456);
  });
  it('rejects garbage', () => {
    expect(parseAmountCents('')).toBeNull();
    expect(parseAmountCents('abc')).toBeNull();
    expect(parseAmountCents('12.345')).toBeNull();
  });
});

describe('fmt', () => {
  it('formats euro', () => {
    expect(fmt(123456)).toContain('1,234.56');
  });
});
