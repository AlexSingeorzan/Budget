import type { Account, AppData, Goal, ISODate } from '../model/types';
import { DEFAULT_CATEGORIES } from '../categorize/seeds';
import { addMonths } from '../model/dates';
import type { RawTransaction } from '../import/parse';
import { mergeTransactions } from '../import/merge';

/** Deterministic PRNG so demo data is stable between reloads. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_ACCOUNTS: Account[] = [
  { id: 'boi-current', name: 'BOI Current', institution: 'Bank of Ireland', kind: 'current', currency: 'EUR' },
  { id: 'revolut-current', name: 'Revolut', institution: 'Revolut', kind: 'current', currency: 'EUR' },
];

export function defaultGoals(today: ISODate): Goal[] {
  const mk = (
    id: string, name: string, icon: string, target: number, starting: number,
    targetDate: ISODate | null, monthly: number,
    opts: Partial<Goal> = {},
  ): Goal => ({
    id, name, icon,
    kind: 'fixed',
    targetCents: target,
    emergencyMonths: 6,
    startingCents: starting,
    contributions: [],
    targetDate,
    plannedMonthlyCents: monthly,
    priority: 2,
    essential: false,
    inflationRatePct: 0,
    notes: '',
    archived: false,
    createdAt: today,
    ...opts,
  });
  return [
    mk('emergency-fund', 'Emergency Fund', 'lifebuoy', 1_500_000, 920_000, null, 40_000, {
      kind: 'emergencyFund', priority: 1, essential: true,
    }),
    mk('mortgage-saver', 'Mortgage Saver', 'home', 7_500_000, 3_850_000, '2028-01-31', 120_000, { priority: 1, essential: true }),
    mk('gifts-events', 'Gifts & Events', 'gift', 150_000, 42_000, addMonths(today, 6), 15_000),
    mk('car-nct', 'Car / NCT Buffer', 'car', 200_000, 65_000, addMonths(today, 10), 12_000),
    mk('pension-milly', 'Pension (Milly)', 'sprout', 2_000_000, 480_000, null, 25_000, { priority: 3, essential: true }),
    mk('pension-alex', 'Pension (Alex)', 'sprout', 2_000_000, 510_000, null, 25_000, { priority: 3, essential: true }),
  ];
}

/**
 * Generate ~12 months of realistic Irish transactions across two accounts:
 * salary into BOI, monthly top-up transfer to Revolut, bills, groceries,
 * coffee habit, takeaways, fuel, shopping, savings transfers — including
 * deliberate patterns for the engines to find (Netflix price rise, coffee
 * creep, payday splurges, Amazon repeats, micro-taps).
 */
export function generateDemoData(today: ISODate): AppData {
  const rand = mulberry32(42);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const between = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo));
  const start = addMonths(today, -12).slice(0, 8) + '01';

  const boi: RawTransaction[] = [];
  const rev: RawTransaction[] = [];
  const push = (list: RawTransaction[], date: ISODate, description: string, amountCents: number) => {
    if (date > today) return;
    list.push({ date, description, amountCents, balanceCents: null, currency: 'EUR' });
  };

  for (let m = 0; m < 13; m++) {
    const monthStart = addMonths(start, m);
    if (monthStart > today) break;
    const ym = monthStart.slice(0, 7);
    const day = (d: number) => `${ym}-${String(d).padStart(2, '0')}`;
    const monthIndex = m;

    // Income (two salaries — Alex & Milly) & internal transfer
    push(boi, day(25), 'JP MORGAN PAYROLL', 385_000);
    push(boi, day(15), 'TECHCORP SALARY MILLY', 231_000);
    push(boi, day(26), 'Transfer to Revolut top up', -150_000);
    push(rev, day(26), 'Top-Up by *4412', 150_000);

    // Fixed bills (BOI)
    push(boi, day(1), 'RENT STANDING ORDER', -140_000);
    push(boi, day(3), 'ELECTRIC IRELAND', -[11_000, 13_500, 14_800][monthIndex % 3] - between(0, 2_000));
    push(boi, day(5), 'VODAFONE IRELAND', -3_500);
    push(boi, day(8), 'AXA INSURANCE DAC', -6_200);
    push(boi, day(28), 'BOI SAVINGS TRANSFER', -80_000);

    // Subscriptions (Revolut) — Netflix price rise after month 6
    push(rev, day(2), 'SPOTIFY P2E4A7', -1_199);
    push(rev, day(4), 'APPLE.COM/BILL ICLOUD', -349);
    push(rev, day(6), 'NETFLIX.COM', monthIndex < 6 ? -1_599 : -1_799);
    push(rev, day(9), 'APPLECARE SERVICES', -1_099);
    push(rev, day(12), 'FLYEFIT MEMBERSHIP', -3_400);
    push(rev, day(15), 'CHATGPT SUBSCRIPTION', -2_300);

    // Groceries: 7–9 shops
    for (let i = 0, n = between(7, 9); i < n; i++) {
      push(rev, day(between(1, 28)), pick(['TESCO STORES 5644', 'LIDL DUBLIN', 'DUNNES STORES', 'SUPERVALU RANELAGH']), -between(1_800, 9_500));
    }
    // Coffee habit with gentle creep
    for (let i = 0, n = between(12, 18); i < n; i++) {
      push(rev, day(between(1, 28)), pick(['STARBUCKS GRAFTON ST', 'BUTLERS CHOCOLATE CAFE', 'INSOMNIA COFFEE']), -between(380, 520) - monthIndex * 8);
    }
    // Takeaway — heavier right after payday (25th–30th)
    for (let i = 0, n = between(4, 7); i < n; i++) {
      const late = rand() < 0.5;
      push(rev, day(late ? between(25, 28) : between(1, 24)), pick(['DELIVEROO', 'JUST EAT IE']), -between(1_800, 4_200));
    }
    // Eating out & date nights
    for (let i = 0, n = between(3, 5); i < n; i++) {
      push(rev, day(between(1, 28)), pick(['MCDONALDS ORDER', 'NANDOS DUNDRUM', 'BUNSEN TEMPLE BAR', 'MILANO DAWSON ST']), -between(1_500, 6_800));
    }
    // Fuel
    for (let i = 0; i < 3; i++) {
      push(rev, day(between(2, 27)), pick(['CIRCLE K SANTRY', 'MAXOL BALLYMUN', 'APPLEGREEN M1']), -between(5_800, 7_600));
    }
    // Transport & grooming
    push(rev, day(between(3, 20)), 'LEAP CARD TOPUP', -2_000);
    if (monthIndex % 2 === 0) push(rev, day(between(10, 24)), 'SAMS BARBERS', -2_800);
    if (monthIndex % 2 === 1) push(rev, day(between(10, 24)), 'POLISHED NAILS STUDIO', -4_500);
    // Amazon repeat orders + micro purchases
    for (let i = 0, n = between(3, 6); i < n; i++) {
      push(rev, day(between(1, 28)), 'AMAZON.CO.UK ORDER', -between(900, 4_800));
    }
    for (let i = 0, n = between(6, 10); i < n; i++) {
      push(rev, day(between(1, 28)), pick(['SPAR CAMDEN ST', 'CENTRA CONVENIENCE', 'APPLEGREEN SHOP']), -between(150, 480));
    }
    // Occasional: cash, P2P, pharmacy, cinema, clothes
    if (rand() < 0.7) push(rev, day(between(5, 26)), 'ATM WITHDRAWAL DAME ST', -between(4_000, 10_000));
    if (rand() < 0.8) push(rev, day(between(5, 26)), 'To Kevin Murphy', -between(2_000, 6_000));
    if (rand() < 0.6) push(rev, day(between(3, 27)), 'BOOTS PHARMACY', -between(800, 3_200));
    if (rand() < 0.5) push(rev, day(between(3, 27)), 'ODEON CINEMA POINT SQ', -between(1_200, 2_600));
    if (rand() < 0.7) push(rev, day(between(3, 27)), pick(['ZARA DUBLIN', 'PENNEYS MARY ST', 'H & M DUNDRUM']), -between(1_500, 8_900));
  }

  // Running balances (statements carry balances; engines use the latest).
  fillBalances(boi, 512_000);
  fillBalances(rev, 186_500);

  const categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  let merge = mergeTransactions([], boi, DEMO_ACCOUNTS[0], 'demo-boi.pdf', []);
  merge = mergeTransactions(merge.transactions, rev, DEMO_ACCOUNTS[1], 'demo-revolut.pdf', []);

  return {
    schemaVersion: 1,
    accounts: DEMO_ACCOUNTS,
    transactions: merge.transactions,
    categories,
    goals: defaultGoals(today),
    learnedRules: [],
    settings: { currency: 'EUR', paydayDayOfMonth: 25 },
  };
}

function fillBalances(txs: RawTransaction[], startingCents: number) {
  txs.sort((a, b) => a.date.localeCompare(b.date));
  let balance = startingCents;
  for (const t of txs) {
    balance += t.amountCents;
    t.balanceCents = balance;
  }
}

export function emptyData(today: ISODate): AppData {
  return {
    schemaVersion: 1,
    accounts: DEMO_ACCOUNTS,
    transactions: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    goals: defaultGoals(today),
    learnedRules: [],
    settings: { currency: 'EUR', paydayDayOfMonth: null },
  };
}
