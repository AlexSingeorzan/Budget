import { useState } from 'react';
import { actions, uid } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Modal, Section, Tag } from '../components/ui';
import { Icon } from '../components/icons';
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
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Categories</div>
        <h1 className="headline" style={{ maxWidth: 700 }}>
          Your money, organised the way you think about it.
        </h1>
        <p className="muted" style={{ marginTop: 10 }}>Add, rename, archive — the intelligence adapts.</p>
        <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <button className="btn primary" onClick={() => setCreating(true)}>New category</button>
          <button className="btn ghost" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Hide' : 'Show'} archived
          </button>
        </div>
      </Section>

      {GROUPS.map((group, gi) => {
        const cats = d.data.categories.filter((c) => c.group === group.id && (showArchived || !c.archived));
        if (cats.length === 0) return null;
        return (
          <Section key={group.id} eyebrow={group.label} delay={80 + gi * 50}>
            <Card>
              <div className="list">
                {cats.map((c) => {
                  const avg = avgMonthlySpend(d.data.transactions, c.id, d.today, 3);
                  return (
                    <div className="list-row" key={c.id} style={{ opacity: c.archived ? 0.4 : 1 }}>
                      <div className="glyph"><Icon name={c.icon} /></div>
                      <div className="grow">
                        <div className="primary">
                          {c.name}
                          {c.discretionary && <span style={{ marginLeft: 10 }}><Tag>flexible</Tag></span>}
                          {c.essential && <span style={{ marginLeft: 6 }}><Tag accent>essential</Tag></span>}
                        </div>
                        <div className="secondary">
                          {avg > 0 && `~${fmtWhole(avg)}/month`}
                          {c.monthlyBudgetCents !== null && ` · budget ${fmtWhole(c.monthlyBudgetCents)}`}
                        </div>
                      </div>
                      <button className="btn ghost small" onClick={() => setEditing(c)}>Edit</button>
                      <button className="btn ghost small" onClick={() => actions.archiveCategory(c.id, !c.archived)}>
                        {c.archived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </Card>
          </Section>
        );
      })}

      {(editing || creating) && (
        <CategoryModal existing={editing} onClose={() => { setEditing(null); setCreating(false); }} />
      )}
    </>
  );
}

const CATEGORY_ICONS = [
  'box', 'cart', 'dining', 'coffee', 'cup', 'bag', 'heart', 'gift', 'film', 'pill',
  'plane', 'sparkle', 'banknote', 'home', 'bolt', 'phone', 'repeat', 'dumbbell',
  'shield', 'fuel', 'bus', 'scissors', 'card', 'bank', 'sprout', 'chart', 'briefcase', 'coins',
];

function CategoryModal({ existing, onClose }: { existing: Category | null; onClose: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'box');
  const [group, setGroup] = useState<CategoryGroup>(existing?.group ?? 'spending');
  const [discretionary, setDiscretionary] = useState(existing?.discretionary ?? true);
  const [essential, setEssential] = useState(existing?.essential ?? false);
  const [budget, setBudget] = useState(existing?.monthlyBudgetCents != null ? String(existing.monthlyBudgetCents / 100) : '');

  return (
    <Modal title={existing ? `Edit ${existing.name}` : 'New category'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <label className="field">
          Name
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Japan trip spending" />
        </label>
        <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          Icon
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {CATEGORY_ICONS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIcon(i)}
                className="glyph"
                style={{
                  cursor: 'pointer',
                  border: 'none',
                  outline: i === icon ? '2px solid var(--cobalt)' : 'none',
                  background: i === icon ? 'rgba(42,70,208,0.1)' : undefined,
                }}
              >
                <Icon name={i} size={18} />
              </button>
            ))}
          </div>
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
        <label className="check">
          <input type="checkbox" checked={discretionary} onChange={(e) => setDiscretionary(e.target.checked)} />
          Flexible — the goal planner may suggest trimming it
        </label>
        <label className="check">
          <input type="checkbox" checked={essential} onChange={(e) => setEssential(e.target.checked)} />
          Essential — counts towards emergency-fund sizing
        </label>
        <button
          className="btn primary"
          disabled={!name.trim()}
          onClick={() => {
            actions.upsertCategory({
              id: existing?.id ?? uid('cat'),
              name: name.trim(),
              icon: icon || 'box',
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
