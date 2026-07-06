import type { Category, Cents, ISODate, Transaction } from '../model/types';
import { avgMonthlySpend } from '../analytics/aggregate';
import { fmt, fmtWhole } from '../model/money';

export interface FundingCut {
  categoryId: string;
  name: string;
  icon: string;
  avgMonthlyCents: Cents;
  cutPct: number;
  cutMonthlyCents: Cents;
}

export interface FundingPlan {
  requiredMonthlyCents: Cents;
  coveredCents: Cents;
  shortfallCents: Cents;
  fullyFunded: boolean;
  uniformCutPct: number;
  cuts: FundingCut[];
  narrative: string[];
}

/** Never suggest cutting a discretionary category by more than this. */
const MAX_CUT_PCT = 30;
/** Ignore categories with less than €10/month of average spend. */
const MIN_AVG_CENTS = 1_000;
/** Drop suggested cuts smaller than €5/month — not worth the friction. */
const MIN_CUT_CENTS = 500;

/**
 * The "fund the Rolex from your takeaways" engine.
 *
 * Looks at real average monthly spend in discretionary categories and finds
 * the smallest uniform percentage cut (capped at 30%) that covers the goal's
 * required monthly saving — without touching any existing savings plan.
 */
export function suggestFunding(
  requiredMonthlyCents: Cents,
  transactions: Transaction[],
  categories: Category[],
  today: ISODate,
): FundingPlan {
  const pool = categories
    .filter((c) => c.discretionary && !c.archived)
    .map((c) => ({ cat: c, avg: avgMonthlySpend(transactions, c.id, today, 3) }))
    .filter((e) => e.avg >= MIN_AVG_CENTS)
    .sort((a, b) => b.avg - a.avg);

  const totalDiscretionary = pool.reduce((s, e) => s + e.avg, 0);

  if (requiredMonthlyCents <= 0 || pool.length === 0) {
    return {
      requiredMonthlyCents,
      coveredCents: 0,
      shortfallCents: Math.max(0, requiredMonthlyCents),
      fullyFunded: requiredMonthlyCents <= 0,
      uniformCutPct: 0,
      cuts: [],
      narrative:
        requiredMonthlyCents <= 0
          ? ['This goal needs no extra monthly saving.']
          : ['Not enough discretionary spending history yet to suggest cuts — import more statements.'],
    };
  }

  const uniformCutPct = Math.min(MAX_CUT_PCT, Math.ceil((requiredMonthlyCents / totalDiscretionary) * 100));
  const cuts: FundingCut[] = [];
  let covered = 0;
  for (const { cat, avg } of pool) {
    if (covered >= requiredMonthlyCents) break;
    const cut = Math.min(Math.round((avg * uniformCutPct) / 100), requiredMonthlyCents - covered);
    if (cut < MIN_CUT_CENTS) continue;
    cuts.push({
      categoryId: cat.id,
      name: cat.name,
      icon: cat.icon,
      avgMonthlyCents: avg,
      cutPct: Math.round((cut / avg) * 100),
      cutMonthlyCents: cut,
    });
    covered += cut;
  }

  const fullyFunded = covered >= requiredMonthlyCents;
  const shortfall = Math.max(0, requiredMonthlyCents - covered);

  const narrative: string[] = [];
  if (fullyFunded) {
    narrative.push(
      `Reducing ${cuts.length === 1 ? cuts[0].name : `these ${cuts.length} categories`} by about ${uniformCutPct}% ` +
        `would completely fund this goal without reducing any existing savings goals.`,
    );
  } else if (covered > 0) {
    narrative.push(
      `Even cutting all discretionary spending by ${MAX_CUT_PCT}% covers ${fmt(covered)} of the ` +
        `${fmt(requiredMonthlyCents)}/month needed — you'd still be ${fmt(shortfall)}/month short. ` +
        `Consider a later target date or a lump-sum deposit.`,
    );
  }
  for (const c of cuts) {
    narrative.push(
      `${c.icon} ${c.name}: you spend ${fmtWhole(c.avgMonthlyCents)}/month — trim ${c.cutPct}% to free ${fmtWhole(c.cutMonthlyCents)}/month.`,
    );
  }

  return {
    requiredMonthlyCents,
    coveredCents: covered,
    shortfallCents: shortfall,
    fullyFunded,
    uniformCutPct,
    cuts,
    narrative,
  };
}
