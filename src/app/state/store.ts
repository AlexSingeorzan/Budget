import { useSyncExternalStore } from 'react';
import type { AppData, Category, Goal, ISODate, Transaction } from '@core/model/types';
import { todayISO } from '@core/model/dates';
import { learnCorrection, recategorizeAll } from '@core/categorize/engine';
import { detectInternalTransfers, mergeTransactions } from '@core/import/merge';
import type { RawTransaction } from '@core/import/parse';
import { emptyData, generateDemoData } from '@core/demo/seed';

const STORAGE_KEY = 'financeos-v1';

export interface UIState {
  view: 'dashboard' | 'transactions' | 'goals' | 'timeline' | 'coach' | 'review' | 'import' | 'categories';
  isDemo: boolean;
  /** One-shot intent consumed by the target view (e.g. FAB → open goal wizard). */
  intent: 'create-goal' | null;
}

interface StoreState {
  data: AppData;
  ui: UIState;
}

function load(): StoreState {
  const today = todayISO();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { data: AppData; isDemo: boolean };
      // Demo data is regenerated fresh each load (keeps it relative to today
      // and picks up new seed content); real data is preserved as-is.
      if (parsed.data?.schemaVersion === 1 && !parsed.isDemo) {
        return { data: parsed.data, ui: { view: 'dashboard', isDemo: false, intent: null } };
      }
    }
  } catch {
    // corrupted storage → start fresh below
  }
  return { data: generateDemoData(today), ui: { view: 'dashboard', isDemo: true, intent: null } };
}

let state: StoreState = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function emit() {
  for (const l of listeners) l();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ data: state.data, isDemo: state.ui.isDemo }));
    } catch {
      // storage full — data stays in memory for the session
    }
  }, 300);
}

function setData(update: (d: AppData) => AppData) {
  state = { data: update(state.data), ui: state.ui };
  emit();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState(): StoreState {
  return state;
}

export function useStore(): StoreState {
  return useSyncExternalStore(subscribe, getState);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const actions = {
  navigate(view: UIState['view'], intent: UIState['intent'] = null) {
    state = { ...state, ui: { ...state.ui, view, intent } };
    emit();
  },

  consumeIntent() {
    if (!state.ui.intent) return;
    state = { ...state, ui: { ...state.ui, intent: null } };
    emit();
  },

  importStatement(raw: RawTransaction[], accountId: string, sourceName: string) {
    const account = state.data.accounts.find((a) => a.id === accountId);
    if (!account) return { added: 0, duplicates: 0, transfersDetected: 0 };
    // First real import replaces demo data entirely.
    const base = state.ui.isDemo ? emptyData(todayISO()) : state.data;
    const result = mergeTransactions(base.transactions, raw, account, sourceName, base.learnedRules);
    state = {
      data: { ...base, transactions: result.transactions },
      ui: { ...state.ui, isDemo: false },
    };
    emit();
    return result;
  },

  setTransactionCategory(txId: string, categoryId: string) {
    setData((d) => {
      const tx = d.transactions.find((t) => t.id === txId);
      if (!tx) return d;
      const learned = learnCorrection(d.learnedRules, tx.merchant, categoryId, todayISO());
      const transactions = recategorizeAll(
        d.transactions.map((t) => (t.id === txId ? { ...t, categoryId, categorySource: 'manual' as const } : t)),
        learned,
      );
      return { ...d, transactions, learnedRules: learned };
    });
  },

  toggleTransfer(txId: string) {
    setData((d) => ({
      ...d,
      transactions: d.transactions.map((t) =>
        t.id === txId ? { ...t, isTransfer: !t.isTransfer, transferPairId: null } : t,
      ),
    }));
  },

  redetectTransfers() {
    setData((d) => {
      const transactions = d.transactions.map((t) => ({ ...t }));
      detectInternalTransfers(transactions);
      return { ...d, transactions };
    });
  },

  upsertCategory(category: Category) {
    setData((d) => {
      const exists = d.categories.some((c) => c.id === category.id);
      return {
        ...d,
        categories: exists ? d.categories.map((c) => (c.id === category.id ? category : c)) : [...d.categories, category],
      };
    });
  },

  archiveCategory(id: string, archived: boolean) {
    setData((d) => ({
      ...d,
      categories: d.categories.map((c) => (c.id === id ? { ...c, archived } : c)),
    }));
  },

  upsertGoal(goal: Goal) {
    setData((d) => {
      const exists = d.goals.some((g) => g.id === goal.id);
      return { ...d, goals: exists ? d.goals.map((g) => (g.id === goal.id ? goal : g)) : [...d.goals, goal] };
    });
  },

  contributeToGoal(goalId: string, amountCents: number, date: ISODate, note?: string) {
    setData((d) => ({
      ...d,
      goals: d.goals.map((g) =>
        g.id === goalId ? { ...g, contributions: [...g.contributions, { date, amountCents, note }] } : g,
      ),
    }));
  },

  archiveGoal(id: string, archived: boolean) {
    setData((d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, archived } : g)) }));
  },

  deleteGoal(id: string) {
    setData((d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id) }));
  },

  loadDemoData() {
    state = { data: generateDemoData(todayISO()), ui: { ...state.ui, isDemo: true } };
    emit();
  },

  clearAllData() {
    state = { data: emptyData(todayISO()), ui: { ...state.ui, isDemo: false } };
    emit();
  },
};

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export type { Transaction };
