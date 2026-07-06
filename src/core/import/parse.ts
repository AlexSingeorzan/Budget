import type { AccountKind, Cents, ISODate } from '../model/types';
import { parseAmountCents } from '../model/money';
import { parseStatementDate } from '../model/dates';

/** A transaction as parsed from a statement, before dedupe/categorisation. */
export interface RawTransaction {
  date: ISODate;
  description: string;
  amountCents: Cents;
  balanceCents: Cents | null;
  currency: string;
}

export interface ParsedStatement {
  bank: string;
  accountKind: AccountKind;
  currency: string;
  transactions: RawTransaction[];
  warnings: string[];
}

/**
 * A statement format. `detect` scores the extracted text; the highest-scoring
 * format parses it. New banks are added by appending to FORMATS — nothing
 * else in the app changes.
 */
export interface StatementFormat {
  id: string;
  bank: string;
  accountKind: AccountKind;
  detect(text: string): number;
  parse(lines: string[]): ParsedStatement;
}

const DATE_LINE = /^(\d{1,2}\s+[A-Za-z]{3,4}\.?,?\s+\d{4}|[A-Za-z]{3,4}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}[\/.]\d{1,2}[\/.]\d{4}|\d{4}-\d{2}-\d{2})\b/;
// Money columns on statements always carry decimals — requiring them stops
// store numbers ("TESCO STORES 5644") being mistaken for amounts.
const AMOUNT = /[-−(]?\s*[€$£]?\s*\d{1,3}(?:[,.]\d{3})*[.,]\d{2}\s*[)-]?/;

function extractTrailingAmounts(line: string): { text: string; amounts: string[] } {
  // Pull all currency-looking tokens from the end of the line.
  const amounts: string[] = [];
  let rest = line.trim();
  const tail = new RegExp(`(${AMOUNT.source})\\s*$`);
  while (amounts.length < 3) {
    const m = rest.match(tail);
    if (!m || !/\d/.test(m[1])) break;
    amounts.unshift(m[1].trim());
    rest = rest.slice(0, m.index).trim();
  }
  return { text: rest, amounts };
}

/**
 * Generic table walker used by all three launch formats. Statement tables
 * flatten (via PDF text extraction) into lines shaped like:
 *   <date> <description...> [money out] [money in] [balance]
 * Descriptions can wrap onto continuation lines without a date.
 */
function parseTable(
  lines: string[],
  opts: {
    bank: string;
    accountKind: AccountKind;
    /** true if a single signed amount column (credit cards), false for out/in/balance columns. */
    signedSingleColumn: boolean;
    /** Spending is positive on credit-card statements → flip sign. */
    invert: boolean;
  },
): ParsedStatement {
  const txs: RawTransaction[] = [];
  const warnings: string[] = [];
  let current: { date: ISODate; parts: string[]; amounts: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const { date, parts, amounts } = current;
    current = null;
    const description = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (!description || amounts.length === 0) return;
    let amount: Cents | null = null;
    let balance: Cents | null = null;

    if (opts.signedSingleColumn) {
      amount = parseAmountCents(amounts[0]);
    } else if (amounts.length >= 2) {
      // out/in [+ balance]: exactly one of out/in is populated per row, so with
      // 2 tokens we can't tell "out+balance" from "in+balance" — use sign hints.
      const parsed = amounts.map(parseAmountCents);
      if (amounts.length >= 3) {
        const out = parsed[amounts.length - 3];
        const inn = parsed[amounts.length - 2];
        balance = parsed[amounts.length - 1];
        amount = out && out !== 0 ? -Math.abs(out) : inn;
      } else {
        // amount + balance: direction is ambiguous from text alone — default to
        // money-out, then fix signs from consecutive balance deltas below.
        const [a, b] = parsed;
        balance = b;
        amount = a === null ? null : -Math.abs(a);
      }
    } else {
      amount = parseAmountCents(amounts[0]);
    }
    if (amount === null || amount === 0) return;
    if (opts.invert) amount = -amount;
    txs.push({ date, description, amountCents: amount, balanceCents: balance, currency: 'EUR' });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const dateMatch = line.match(DATE_LINE);
    if (dateMatch && line.startsWith(dateMatch[0])) {
      flush();
      const date = parseStatementDate(dateMatch[1]);
      if (!date) continue;
      const rest = line.slice(dateMatch[0].length).trim();
      const { text, amounts } = extractTrailingAmounts(rest);
      current = { date, parts: text ? [text] : [], amounts };
      if (amounts.length > 0) flush();
    } else if (current) {
      const { text, amounts } = extractTrailingAmounts(line);
      if (text) current.parts.push(text);
      if (amounts.length > 0) {
        current.amounts = amounts;
        flush();
      }
    }
  }
  flush();

  // Sign correction from balance deltas: if this row's balance changed by
  // exactly ±|amount| versus the previous row's balance, trust the delta.
  for (let i = 1; i < txs.length; i++) {
    const prev = txs[i - 1].balanceCents;
    const cur = txs[i].balanceCents;
    if (prev === null || cur === null) continue;
    const delta = cur - prev;
    if (Math.abs(delta) === Math.abs(txs[i].amountCents)) txs[i].amountCents = delta;
  }

  if (txs.length === 0) warnings.push('No transactions found — the file may be scanned (image-only) or an unsupported layout.');
  return { bank: opts.bank, accountKind: opts.accountKind, currency: 'EUR', transactions: txs, warnings };
}

const FORMATS: StatementFormat[] = [
  {
    id: 'revolut-current',
    bank: 'Revolut',
    accountKind: 'current',
    detect: (t) => score(t, [/revolut/i, /account statement/i, /money out/i, /money in/i]),
    parse: (lines) => parseTable(lines, { bank: 'Revolut', accountKind: 'current', signedSingleColumn: false, invert: false }),
  },
  {
    id: 'revolut-credit',
    bank: 'Revolut Credit',
    accountKind: 'credit',
    detect: (t) => score(t, [/revolut/i, /credit/i, /statement/i]),
    parse: (lines) => parseTable(lines, { bank: 'Revolut Credit', accountKind: 'credit', signedSingleColumn: true, invert: true }),
  },
  {
    id: 'boi-current',
    bank: 'Bank of Ireland',
    accountKind: 'current',
    detect: (t) => score(t, [/bank of ireland/i, /statement/i, /(withdrawn|debit)/i, /(lodged|credit)/i]),
    parse: (lines) => parseTable(lines, { bank: 'Bank of Ireland', accountKind: 'current', signedSingleColumn: false, invert: false }),
  },
];

function score(text: string, patterns: RegExp[]): number {
  return patterns.reduce((s, p) => s + (p.test(text) ? 1 : 0), 0) / patterns.length;
}

/** Parse extracted statement text (PDF text layer or pasted text). */
export function parseStatementText(text: string): ParsedStatement {
  const lines = text.split(/\r?\n/);
  let best = FORMATS[0];
  let bestScore = -1;
  for (const f of FORMATS) {
    const s = f.detect(text);
    if (s > bestScore) {
      bestScore = s;
      best = f;
    }
  }
  const parsed = best.parse(lines);
  if (bestScore < 0.5) {
    parsed.warnings.unshift(`Could not confidently identify the bank (best guess: ${best.bank}). Parsed with the generic table reader.`);
  }
  return parsed;
}

/**
 * Parse a CSV export (Revolut app → Statement → Excel/CSV, or any
 * date/description/amount[/balance] CSV). More reliable than PDF when available.
 */
export function parseStatementCSV(text: string): ParsedStatement {
  const rows = splitCSV(text);
  const warnings: string[] = [];
  if (rows.length < 2) {
    return { bank: 'CSV', accountKind: 'current', currency: 'EUR', transactions: [], warnings: ['Empty CSV file.'] };
  }
  const header = rows[0].map((h) => h.toLowerCase().trim());
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = col('completed date', 'date');
  const iDesc = col('description', 'details', 'narrative', 'reference');
  const iAmount = col('amount');
  const iOut = col('money out', 'debit', 'paid out', 'withdrawn');
  const iIn = col('money in', 'credit', 'paid in', 'lodged');
  const iBal = col('balance');
  const iCur = col('currency');
  const txs: RawTransaction[] = [];

  for (const row of rows.slice(1)) {
    if (row.every((c) => !c.trim())) continue;
    const date = parseStatementDate((row[iDate] ?? '').split(' ')[0]) ?? parseStatementDate(row[iDate] ?? '');
    if (!date) continue;
    let amount: Cents | null = null;
    if (iAmount >= 0) amount = parseAmountCents(row[iAmount] ?? '');
    else {
      const out = iOut >= 0 ? parseAmountCents(row[iOut] ?? '') : null;
      const inn = iIn >= 0 ? parseAmountCents(row[iIn] ?? '') : null;
      amount = out && out !== 0 ? -Math.abs(out) : inn;
    }
    if (amount === null || amount === 0) continue;
    txs.push({
      date,
      description: (row[iDesc] ?? 'Unknown').trim(),
      amountCents: amount,
      balanceCents: iBal >= 0 ? parseAmountCents(row[iBal] ?? '') : null,
      currency: iCur >= 0 && row[iCur]?.trim() ? row[iCur].trim().toUpperCase() : 'EUR',
    });
  }
  if (txs.length === 0) warnings.push('No transactions recognised in this CSV.');
  return { bank: 'CSV import', accountKind: 'current', currency: 'EUR', transactions: txs, warnings };
}

function splitCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}
