import type { Account, LearnedRule, Transaction } from '../model/types';
import type { RawTransaction } from './parse';
import { categorize, normalizeMerchant } from '../categorize/engine';

/**
 * Stable transaction identity: account + date + amount + normalised description
 * + occurrence index (so two genuine identical coffees on the same day survive,
 * but re-uploading an overlapping statement never duplicates anything).
 */
export function transactionKey(accountId: string, t: RawTransaction, occurrence: number): string {
  const desc = t.description.toLowerCase().replace(/\s+/g, ' ').trim();
  return `${accountId}|${t.date}|${t.amountCents}|${desc}|${occurrence}`;
}

export interface MergeResult {
  transactions: Transaction[];
  added: number;
  duplicates: number;
  transfersDetected: number;
}

/**
 * Merge newly parsed transactions into the existing ledger:
 * assigns occurrence indexes within the incoming batch, drops anything already
 * present, auto-categorises the rest, then re-runs transfer detection globally.
 */
export function mergeTransactions(
  existing: Transaction[],
  incoming: RawTransaction[],
  account: Account,
  sourceName: string,
  learned: LearnedRule[],
): MergeResult {
  const existingKeys = new Set(existing.map((t) => t.id));
  const batchCounts = new Map<string, number>();
  const fresh: Transaction[] = [];
  let duplicates = 0;

  for (const raw of incoming) {
    const baseKey = transactionKey(account.id, raw, 0).replace(/\|0$/, '');
    const occurrence = batchCounts.get(baseKey) ?? 0;
    batchCounts.set(baseKey, occurrence + 1);
    const id = `${baseKey}|${occurrence}`;
    if (existingKeys.has(id)) {
      duplicates++;
      continue;
    }
    existingKeys.add(id);
    const merchant = normalizeMerchant(raw.description);
    const { categoryId, source } = categorize(
      { merchant, description: raw.description, amountCents: raw.amountCents },
      learned,
    );
    fresh.push({
      id,
      accountId: account.id,
      date: raw.date,
      description: raw.description,
      merchant,
      amountCents: raw.amountCents,
      currency: raw.currency,
      balanceCents: raw.balanceCents,
      categoryId,
      categorySource: source,
      isTransfer: false,
      transferPairId: null,
      importedFrom: sourceName,
      occurrence,
    });
  }

  const merged = [...existing, ...fresh].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const transfersDetected = detectInternalTransfers(merged);
  return { transactions: merged, added: fresh.length, duplicates, transfersDetected };
}

const TRANSFER_HINT =
  /\b(transfer|top[- ]?up|topup|revolut|to pocket|from pocket|vault|own account|internal|to (savings|current|credit))\b/i;

/**
 * Detect internal transfers: opposite amounts on different accounts within a
 * 3-day window, at least one side carrying a transfer-ish description.
 * Mutates `isTransfer`/`transferPairId` in place; returns pairs found this run.
 */
export function detectInternalTransfers(transactions: Transaction[]): number {
  let found = 0;
  const candidates = transactions.filter((t) => !t.isTransfer);
  // Index money-in candidates by absolute amount for O(n) matching.
  const inflows = new Map<number, Transaction[]>();
  for (const t of candidates) {
    if (t.amountCents > 0) {
      const list = inflows.get(t.amountCents) ?? [];
      list.push(t);
      inflows.set(t.amountCents, list);
    }
  }
  for (const out of candidates) {
    if (out.amountCents >= 0 || out.isTransfer) continue;
    const matches = inflows.get(-out.amountCents);
    if (!matches) continue;
    const pair = matches.find(
      (inn) =>
        !inn.isTransfer &&
        inn.accountId !== out.accountId &&
        Math.abs(daysBetween(out.date, inn.date)) <= 3 &&
        (TRANSFER_HINT.test(out.description) || TRANSFER_HINT.test(inn.description)),
    );
    if (pair) {
      out.isTransfer = true;
      out.transferPairId = pair.id;
      pair.isTransfer = true;
      pair.transferPairId = out.id;
      found++;
    }
  }
  return found;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}
