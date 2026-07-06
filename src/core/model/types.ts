/**
 * FinanceOS domain model.
 *
 * All money values are integer cents to avoid floating point drift.
 * All dates are ISO `YYYY-MM-DD` strings unless stated otherwise.
 */

export type ID = string;
export type Cents = number;
export type ISODate = string;
export type MonthKey = string; // YYYY-MM

export type CategoryGroup = 'income' | 'bills' | 'debt' | 'spending' | 'savings' | 'system';

export interface Category {
  id: ID;
  name: string;
  group: CategoryGroup;
  icon: string;
  /** Discretionary spend is a candidate for goal-funding suggestions. */
  discretionary: boolean;
  /** Essential spend counts towards emergency-fund sizing. */
  essential: boolean;
  monthlyBudgetCents: Cents | null;
  archived: boolean;
  sortOrder: number;
}

export type AccountKind = 'current' | 'credit' | 'savings';

export interface Account {
  id: ID;
  name: string;
  institution: string;
  kind: AccountKind;
  currency: string;
}

export type CategorySource = 'rule' | 'learned' | 'heuristic' | 'manual' | 'none';

export interface Transaction {
  id: ID;
  accountId: ID;
  date: ISODate;
  description: string;
  /** Normalised merchant key, e.g. "tesco". */
  merchant: string;
  /** Negative = money out, positive = money in. */
  amountCents: Cents;
  currency: string;
  balanceCents: Cents | null;
  categoryId: ID | null;
  categorySource: CategorySource;
  /** Internal transfer between the user's own accounts — excluded from spend analytics. */
  isTransfer: boolean;
  transferPairId: ID | null;
  importedFrom: string;
  /** N-th identical transaction on the same day (for dedupe of genuine repeats). */
  occurrence: number;
}

export type GoalKind = 'fixed' | 'emergencyFund';
export type GoalPriority = 1 | 2 | 3; // 1 = highest

export interface GoalContribution {
  date: ISODate;
  amountCents: Cents;
  note?: string;
}

export interface Goal {
  id: ID;
  name: string;
  icon: string;
  kind: GoalKind;
  /** Target for fixed goals. Ignored for emergency-fund goals (computed from expenses). */
  targetCents: Cents;
  /** Months of essential expenses to cover (emergency-fund goals). */
  emergencyMonths: number;
  /** Balance before logged contributions. */
  startingCents: Cents;
  contributions: GoalContribution[];
  targetDate: ISODate | null;
  plannedMonthlyCents: Cents;
  priority: GoalPriority;
  essential: boolean;
  /** Annual % price inflation applied to the target between now and the target date. */
  inflationRatePct: number;
  notes: string;
  archived: boolean;
  createdAt: ISODate;
}

export interface LearnedRule {
  merchant: string;
  categoryId: ID;
  /** How many times the user has confirmed this mapping. */
  confidence: number;
  updatedAt: ISODate;
}

export interface Settings {
  currency: string;
  /** Day of month salary usually lands (detected, user-overridable). */
  paydayDayOfMonth: number | null;
}

export interface AppData {
  schemaVersion: number;
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  learnedRules: LearnedRule[];
  settings: Settings;
}

export function goalBalanceCents(goal: Goal): Cents {
  return goal.startingCents + goal.contributions.reduce((s, c) => s + c.amountCents, 0);
}
