import type { ISODate, LearnedRule, Transaction } from '../model/types';
import { SEED_RULES } from './seeds';

/**
 * Normalise a raw statement description into a stable merchant key.
 * "TESCO STORES 5644 DUBLIN IE" → "tesco stores"
 * "To Kevin Murphy" → "to kevin murphy"
 */
export function normalizeMerchant(description: string): string {
  return description
    .toLowerCase()
    .replace(/\*+/g, ' ')
    .replace(/\b(ie|irl|ireland|dublin|cork|galway|limerick)\b/g, ' ')
    .replace(/\b\d{2,}\b/g, ' ') // store numbers, refs
    .replace(/\b(card|payment|purchase|pos|vdp|vdc|pos\d*)\b/g, ' ')
    .replace(/[^a-z&.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ');
}

export interface CategorizeResult {
  categoryId: string;
  source: Transaction['categorySource'];
}

/**
 * Categorise one transaction. Precedence:
 *  1. learned rules (things the user has taught the app)
 *  2. seed merchant rules
 *  3. heuristics (salary detection, transfers already excluded upstream)
 */
export function categorize(
  tx: Pick<Transaction, 'merchant' | 'description' | 'amountCents'>,
  learned: LearnedRule[],
): CategorizeResult {
  const byMerchant = learned.find((r) => r.merchant === tx.merchant);
  if (byMerchant) return { categoryId: byMerchant.categoryId, source: 'learned' };

  const haystack = `${tx.merchant} ${tx.description.toLowerCase()}`;
  for (const rule of SEED_RULES) {
    if (rule.pattern.test(haystack)) return { categoryId: rule.categoryId, source: 'rule' };
  }

  // Heuristics
  if (tx.amountCents > 150_000) return { categoryId: 'other-income', source: 'heuristic' };
  if (tx.amountCents > 0) return { categoryId: 'other-income', source: 'heuristic' };

  return { categoryId: 'uncategorized', source: 'none' };
}

/**
 * The user corrected a transaction's category → learn the merchant mapping
 * so every future (and existing auto-categorised) transaction follows.
 * Returns the updated rules plus the transactions that should be recategorised.
 */
export function learnCorrection(
  learned: LearnedRule[],
  merchant: string,
  categoryId: string,
  today: ISODate,
): LearnedRule[] {
  const existing = learned.find((r) => r.merchant === merchant);
  if (existing) {
    return learned.map((r) =>
      r.merchant === merchant
        ? { ...r, categoryId, confidence: r.categoryId === categoryId ? r.confidence + 1 : 1, updatedAt: today }
        : r,
    );
  }
  return [...learned, { merchant, categoryId, confidence: 1, updatedAt: today }];
}

/** Re-run categorisation over transactions after rules changed. Manual picks are preserved. */
export function recategorizeAll(transactions: Transaction[], learned: LearnedRule[]): Transaction[] {
  return transactions.map((tx) => {
    if (tx.categorySource === 'manual' || tx.isTransfer) return tx;
    const result = categorize(tx, learned);
    if (result.categoryId === tx.categoryId && result.source === tx.categorySource) return tx;
    return { ...tx, categoryId: result.categoryId, categorySource: result.source };
  });
}
