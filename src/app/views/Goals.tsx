import { useMemo, useState } from 'react';
import { actions, uid } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Modal, Pill, ProgressBar } from '../components/ui';
import { computeGoalPlan, describeGoalAmounts, type GoalPlan } from '@core/goals/engine';
import { suggestFunding } from '@core/goals/funding';
import { fmt, fmtWhole, parseAmountCents } from '@core/model/money';
import { addMonths, fmtDate, todayISO } from '@core/model/dates';
import type { Goal } from '@core/model/types';

export function Goals({ d }: { d: Derived }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [contributing, setContributing] = useState<GoalPlan | null>(null);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Goals</h1>
          <p className="page-sub">Every savings pot is a plan, not a number.</p>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>＋ Create Goal</button>
      </div>

      <div className="grid cols-2">
        {d.goalPlans.map((p) => (
          <GoalCard key={p.goal.id} plan={p} onContribute={() => setContributing(p)} onEdit={() => setEditing(p.goal)} />
        ))}
      </div>

      {(creating || editing) && (
        <GoalWizard
          d={d}
          existing={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
        />
      )}
      {contributing && <ContributeModal plan={contributing} onClose={() => setContributing(null)} />}
    </>
  );
}

function GoalCard({ plan, onContribute, onEdit }: { plan: GoalPlan; onContribute: () => void; onEdit: () => void }) {
  const g = plan.goal;
  const tone = plan.complete ? 'good' : plan.onTrack === false || (plan.deltaMonthlyCents ?? 0) > 500 ? 'warn' : plan.onTrack ? 'good' : undefined;
  return (
    <Card>
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div className="icon-bubble" style={{ width: 44, height: 44, fontSize: 22 }}>{g.icon}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
            <div style={{ fontSize: 16, fontWeight: 650 }}>{g.name}</div>
            <Pill tone={tone}>{plan.complete ? 'Reached' : plan.onTrack === false ? 'Behind' : plan.onTrack ? 'On track' : `P${g.priority}`}</Pill>
          </div>
          <div style={{ fontSize: 13, color: 'var(--ink-3)', margin: '2px 0 10px' }}>
            {fmt(plan.currentCents)} of {fmt(plan.effectiveTargetCents)}
            {g.kind === 'emergencyFund' && ` (${g.emergencyMonths} months of essentials — sized automatically)`}
            {g.targetDate && ` · by ${fmtDate(g.targetDate)}`}
            {g.inflationRatePct > 0 && ` · +${g.inflationRatePct}%/yr inflation`}
          </div>
          <ProgressBar pct={plan.pctComplete} color={plan.complete ? 'var(--good)' : undefined} />
          <div style={{ fontSize: 13.5, marginTop: 10, fontWeight: 550 }}>{plan.statusMessage}</div>
          {describeGoalAmounts(plan) && (
            <div style={{ fontSize: 12.5, color: 'var(--ink-3)', marginTop: 3 }}>{describeGoalAmounts(plan)}</div>
          )}
          {plan.forecastDate && !plan.complete && (
            <div style={{ fontSize: 12.5, color: 'var(--ink-3)', marginTop: 3 }}>
              Forecast completion: {fmtDate(plan.forecastDate)} at {fmt(plan.plannedMonthlyCents)}/month
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn small primary" onClick={onContribute}>＋ Contribution</button>
            <button className="btn small" onClick={onEdit}>Edit</button>
            <button className="btn small" onClick={() => actions.archiveGoal(g.id, true)}>Archive</button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ContributeModal({ plan, onClose }: { plan: GoalPlan; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const cents = parseAmountCents(amount);
  return (
    <Modal title={`Add to ${plan.goal.name}`} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="field">
          Amount (€) — use a negative amount for a withdrawal
          <input autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250.00" inputMode="decimal" />
        </label>
        <label className="field">
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bonus, monthly saving…" />
        </label>
        {cents !== null && plan.requiredMonthlyCents !== null && cents > 0 && (
          <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>
            After this, you'll need about{' '}
            <strong>{fmt(Math.ceil(Math.max(0, plan.remainingCents - cents) / Math.max(1, plan.monthsRemaining ?? 1)))}/month</strong>{' '}
            to stay on schedule.
          </div>
        )}
        <button
          className="btn primary"
          disabled={!cents}
          onClick={() => {
            if (cents) actions.contributeToGoal(plan.goal.id, cents, todayISO(), note || undefined);
            onClose();
          }}
        >
          Save contribution
        </button>
      </div>
    </Modal>
  );
}

const ICONS = ['🎯', '⌚', '👜', '🗾', '🌴', '💍', '🏠', '💻', '🚗', '🍳', '🏖️', '🛟', '🎉', '🌱', '📈'];

function GoalWizard({ d, existing, onClose }: { d: Derived; existing: Goal | null; onClose: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? '🎯');
  const [kind, setKind] = useState<Goal['kind']>(existing?.kind ?? 'fixed');
  const [target, setTarget] = useState(existing ? String(existing.targetCents / 100) : '');
  const [emergencyMonths, setEmergencyMonths] = useState(existing?.emergencyMonths ?? 6);
  const [current, setCurrent] = useState(existing ? String(existing.startingCents / 100) : '0');
  const [targetDate, setTargetDate] = useState(existing?.targetDate ?? addMonths(todayISO(), 12));
  const [noDeadline, setNoDeadline] = useState(existing ? existing.targetDate === null : false);
  const [monthly, setMonthly] = useState(existing ? String(existing.plannedMonthlyCents / 100) : '');
  const [priority, setPriority] = useState<Goal['priority']>(existing?.priority ?? 2);
  const [essential, setEssential] = useState(existing?.essential ?? false);
  const [inflation, setInflation] = useState(existing?.inflationRatePct ?? 0);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const draft: Goal = {
    id: existing?.id ?? uid('goal'),
    name: name || 'New goal',
    icon,
    kind,
    targetCents: parseAmountCents(target) ?? 0,
    emergencyMonths,
    startingCents: parseAmountCents(current) ?? 0,
    contributions: existing?.contributions ?? [],
    targetDate: noDeadline ? null : targetDate,
    plannedMonthlyCents: parseAmountCents(monthly) ?? 0,
    priority,
    essential,
    inflationRatePct: inflation,
    notes,
    archived: false,
    createdAt: existing?.createdAt ?? todayISO(),
  };

  const preview = useMemo(
    () => computeGoalPlan(draft, { today: d.today, transactions: d.data.transactions, categories: d.data.categories }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, icon, kind, target, emergencyMonths, current, targetDate, noDeadline, monthly, priority, essential, inflation, d],
  );
  const funding = useMemo(
    () =>
      preview.requiredMonthlyCents !== null && preview.requiredMonthlyCents > 0
        ? suggestFunding(preview.requiredMonthlyCents, d.data.transactions, d.data.categories, d.today)
        : null,
    [preview.requiredMonthlyCents, d],
  );

  const valid = name.trim() && (kind === 'emergencyFund' || (parseAmountCents(target) ?? 0) > 0);

  return (
    <Modal title={existing ? 'Edit goal' : 'Create goal'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="field">
          What are you saving for?
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Rolex, Trip to Japan, House deposit…" />
        </label>

        <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          Icon
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {ICONS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIcon(i)}
                className="icon-bubble"
                style={{ cursor: 'pointer', borderColor: i === icon ? 'var(--accent)' : undefined, background: i === icon ? 'var(--accent-soft)' : undefined }}
              >
                {i}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          Goal type
          <select value={kind} onChange={(e) => setKind(e.target.value as Goal['kind'])}>
            <option value="fixed">Fixed target amount</option>
            <option value="emergencyFund">Emergency fund (sized from my real expenses)</option>
          </select>
        </label>

        {kind === 'fixed' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="field">
              Target cost (€)
              <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="12000" inputMode="decimal" />
            </label>
            <label className="field">
              Already saved (€)
              <input value={current} onChange={(e) => setCurrent(e.target.value)} inputMode="decimal" />
            </label>
          </div>
        ) : (
          <label className="field">
            Months of essential expenses to cover: {emergencyMonths}
            <input type="range" min={3} max={12} value={emergencyMonths} onChange={(e) => setEmergencyMonths(Number(e.target.value))} />
          </label>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label className="field">
            Target date
            <input type="date" value={noDeadline ? '' : targetDate} disabled={noDeadline} onChange={(e) => setTargetDate(e.target.value)} />
          </label>
          <label className="field">
            Planned monthly contribution (€)
            <input value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="0" inputMode="decimal" />
          </label>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
          <input type="checkbox" checked={noDeadline} onChange={(e) => setNoDeadline(e.target.checked)} style={{ width: 16, height: 16 }} />
          No deadline — save at my own pace
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <label className="field">
            Priority
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value) as Goal['priority'])}>
              <option value={1}>High</option>
              <option value={2}>Medium</option>
              <option value={3}>Low</option>
            </select>
          </label>
          <label className="field">
            Essential or luxury?
            <select value={essential ? 'e' : 'l'} onChange={(e) => setEssential(e.target.value === 'e')}>
              <option value="e">Essential</option>
              <option value="l">Luxury</option>
            </select>
          </label>
          <label className="field">
            Price inflation %/yr
            <input type="number" min={0} max={20} step={0.5} value={inflation} onChange={(e) => setInflation(Number(e.target.value))} />
          </label>
        </div>

        <label className="field">
          Notes
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        {/* Live plan preview — the intelligence */}
        {valid && (
          <div className="card" style={{ background: 'var(--accent-soft)', borderColor: 'rgba(57,135,229,0.3)' }}>
            <div style={{ fontSize: 14, fontWeight: 650, marginBottom: 6 }}>
              {preview.requiredMonthlyCents !== null ? (
                <>You need to save {fmt(preview.requiredMonthlyCents)}/month — or {fmtWhole(preview.requiredWeeklyCents!)}/week, or {fmt(preview.requiredDailyCents!)}/day.</>
              ) : (
                preview.statusMessage
              )}
            </div>
            {preview.effectiveTargetCents !== draft.targetCents && kind === 'fixed' && (
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                With inflation the real target by {targetDate && fmtDate(targetDate)} is {fmt(preview.effectiveTargetCents)}.
              </div>
            )}
            {kind === 'emergencyFund' && (
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                Six months of your actual essential spending = {fmt(preview.effectiveTargetCents)} — computed from your statements, updated automatically.
              </div>
            )}
            {funding && funding.cuts.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-2)', marginBottom: 6 }}>
                  How to fund it from your real spending
                </div>
                {funding.narrative.map((line, i) => (
                  <div key={i} style={{ fontSize: 12.5, color: i === 0 ? 'var(--ink)' : 'var(--ink-2)', marginBottom: 3, fontWeight: i === 0 ? 600 : 400 }}>
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn primary" disabled={!valid} style={{ flex: 1 }} onClick={() => { actions.upsertGoal(draft); onClose(); }}>
            {existing ? 'Save changes' : 'Create goal'}
          </button>
          {existing && (
            <button className="btn danger" onClick={() => { actions.deleteGoal(existing.id); onClose(); }}>
              Delete
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
