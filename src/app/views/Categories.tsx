import { useState } from 'react';
import { actions, uid } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Modal, Pill } from '../components/ui';
import { avgMonthlySpend } from '@core/analytics/aggregate';
import { fmtWhole, parseAmountCents } from '@core/model/money';
import type { Category, CategoryGroup } from '@core/model/types';

const GROUPS: Array<{ id: CategoryGroup; label: string }> = [
  { id: 'income', label: 'Money coming in' },
  { id: 'bills', label: 'Bills' },
  { id: 'debt', label: 'Debt' },
  { id: 'spending', label: 'Spending' },
  { id: 'savings', label: 'Savings & investing' },
];

export function Categories({ d }: { d: Derived }) {
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Categories</h1>
          <p className="page-sub">Your money, organised the way you think about it. Add, rename, archive — the AI adapts.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={() => setShowArchived((s) => !s)}>{showArchived ? 'Hide' : 'Show'} archived</button>
          <button className="btn primary" onClick={() => setCreating(true)}>＋ New category</button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {GROUPS.map((group) => {
          const cats = d.data.categories.filter((c) => c.group === group.id && (showArchived || !c.archived));
          if (cats.length === 0) return null;
          return (
            <Card key={group.id} title={group.label}>
              {cats.map((c) => {
                const avg = avgMonthlySpend(d.data.transactions, c.id, d.today, 3);
                return (
                  <div className="row" key={c.id} style={{ opacity: c.archived ? 0.45 : 1 }}>
                    <div className="icon-bubble">{c.icon}</div>
                    <div className="grow">
                      <div className="title">
                        {c.name}{' '}
                        {c.discretionary && <Pill>flexible</Pill>} {c.essential && <Pill tone="accent">essential</Pill>}
                      </div>
                      <div className="sub">
                        {avg > 0 && `~${fmtWhole(avg)}/month average`}
                        {c.monthlyBudgetCents !== null && ` · budget ${fmtWhole(c.monthlyBudgetCents)}`}
                      </div>
                    </div>
                    <button className="btn small" onClick={() => setEditing(c)}>Edit</button>
                    <button className="btn small" onClick={() => actions.archiveCategory(c.id, !c.archived)}>
                      {c.archived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                );
              })}
            </Card>
          );
        })}
      </div>

      {(editing || creating) && (
        <CategoryModal
          existing={editing}
          onClose={() => { setEditing(null); setCreating(false); }}
        />
      )}
    </>
  );
}

function CategoryModal({ existing, onClose }: { existing: Category | null; onClose: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? '📦');
  const [group, setGroup] = useState<CategoryGroup>(existing?.group ?? 'spending');
  const [discretionary, setDiscretionary] = useState(existing?.discretionary ?? true);
  const [essential, setEssential] = useState(existing?.essential ?? false);
  const [budget, setBudget] = useState(existing?.monthlyBudgetCents != null ? String(existing.monthlyBudgetCents / 100) : '');

  return (
    <Modal title={existing ? `Edit ${existing.name}` : 'New category'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr', gap: 12 }}>
          <label className="field">
            Icon
            <input value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} style={{ textAlign: 'center', fontSize: 18 }} />
          </label>
          <label className="field">
            Name
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Japan Trip Spending" />
          </label>
        </div>
        <label className="field">
          Group
          <select value={group} onChange={(e) => setGroup(e.target.value as CategoryGroup)}>
            {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </label>
        <label className="field">
          Monthly budget (€, optional)
          <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" placeholder="none" />
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
          <input type="checkbox" checked={discretionary} onChange={(e) => setDiscretionary(e.target.checked)} style={{ width: 16, height: 16 }} />
          Flexible spending — the goal planner may suggest cutting it
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
          <input type="checkbox" checked={essential} onChange={(e) => setEssential(e.target.checked)} style={{ width: 16, height: 16 }} />
          Essential — counts towards emergency-fund sizing
        </label>
        <button
          className="btn primary"
          disabled={!name.trim()}
          onClick={() => {
            actions.upsertCategory({
              id: existing?.id ?? uid('cat'),
              name: name.trim(),
              icon: icon || '📦',
              group,
              discretionary,
              essential,
              monthlyBudgetCents: parseAmountCents(budget),
              archived: existing?.archived ?? false,
              sortOrder: existing?.sortOrder ?? 999,
            });
            onClose();
          }}
        >
          {existing ? 'Save changes' : 'Create category'}
        </button>
      </div>
    </Modal>
  );
}
