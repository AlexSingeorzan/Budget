import { useEffect, useMemo, useState } from 'react';
import { actions, uid, useStore } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Hairline, Modal, Section } from '../components/ui';
import { Icon } from '../components/icons';
import { computeGoalPlan, type GoalPlan } from '@core/goals/engine';
import { suggestFunding } from '@core/goals/funding';
import { fmt, fmtWhole, parseAmountCents } from '@core/model/money';
import { addMonths, fmtDate, todayISO } from '@core/model/dates';
import type { Goal } from '@core/model/types';

export function Goals({ d }: { d: Derived }) {
  const { ui } = useStore();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [contributing, setContributing] = useState<GoalPlan | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (ui.intent === 'create-goal') {
      setCreating(true);
      actions.consumeIntent();
    }
  }, [ui.intent]);

  const onTrack = d.goalPlans.filter((p) => p.complete || p.onTrack !== false).length;

  return (
    <>
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Goals</div>
        <h1 className="headline" style={{ maxWidth: 700 }}>
          {d.goalPlans.length === 0
            ? 'Give every euro a destination.'
            : onTrack === d.goalPlans.length
              ? 'You are on track for every goal.'
              : `On track for ${onTrack} of ${d.goalPlans.length} goals.`}
        </h1>
        <button className="btn primary" style={{ marginTop: 22 }} onClick={() => setCreating(true)}>
          Create goal
        </button>
      </Section>

      <Section delay={100}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {d.goalPlans.map((p) => (
            <GoalObject
              key={p.goal.id}
              plan={p}
              open={expanded === p.goal.id}
              onToggle={() => setExpanded(expanded === p.goal.id ? null : p.goal.id)}
              onContribute={() => setContributing(p)}
              onEdit={() => setEditing(p.goal)}
            />
          ))}
        </div>
      </Section>

      {(creating || editing) && (
        <GoalWizard d={d} existing={editing} onClose={() => { setCreating(false); setEditing(null); }} />
      )}
      {contributing && <ContributeModal plan={contributing} onClose={() => setContributing(null)} />}
    </>
  );
}

function GoalObject(props: {
  plan: GoalPlan;
  open: boolean;
  onToggle: () => void;
  onContribute: () => void;
  onEdit: () => void;
}) {
  const { plan, open } = props;
  const g = plan.goal;
  return (
    <Card lift onClick={props.onToggle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <div className="glyph" style={{ width: 52, height: 52, borderRadius: 18 }}><Icon name={g.icon} size={23} strokeWidth={1.4} /></div>
        <div style={{ flex: 1, minWidth: 180 }}>
          <div className="title-lg" style={{ fontWeight: 500 }}>{g.name}</div>
          <div className="faint small" style={{ marginTop: 2 }}>
            {g.targetDate ? fmtDate(g.targetDate) : 'No deadline'}
            {plan.complete && ' · reached'}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="money-lg">{fmtWhole(plan.currentCents)}</div>
          <div className="faint small">of {fmtWhole(plan.effectiveTargetCents)} · {Math.round(plan.pctComplete)}%</div>
        </div>
      </div>
      <div style={{ marginTop: 22 }}>
        <Hairline pct={plan.pctComplete} />
      </div>

      {open && (
        <div className="disclosure-body" style={{ marginTop: 26 }} onClick={(e) => e.stopPropagation()}>
          <p style={{ fontSize: 15.5, fontWeight: 460 }}>{plan.statusMessage}</p>
          <div className="muted small" style={{ marginTop: 8, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            {plan.requiredMonthlyCents !== null && (
              <span>{fmtWhole(plan.requiredMonthlyCents)}/month · {fmtWhole(plan.requiredWeeklyCents!)}/week · {fmt(plan.requiredDailyCents!)}/day</span>
            )}
            {plan.forecastDate && !plan.complete && <span>Forecast completion {fmtDate(plan.forecastDate)}</span>}
            {g.kind === 'emergencyFund' && <span>Sized from your real essential spending, automatically</span>}
            {g.inflationRatePct > 0 && <span>Inflation-adjusted at {g.inflationRatePct}%/yr</span>}
          </div>
          {g.notes && <p className="faint small" style={{ marginTop: 10 }}>{g.notes}</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 22, flexWrap: 'wrap' }}>
            <button className="btn primary small" onClick={props.onContribute}>Add contribution</button>
            <button className="btn small" onClick={props.onEdit}>Edit</button>
            <button className="btn ghost small" onClick={() => actions.archiveGoal(g.id, true)}>Archive</button>
          </div>
        </div>
      )}
    </Card>
  );
}

function ContributeModal({ plan, onClose }: { plan: GoalPlan; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const cents = parseAmountCents(amount);
  return (
    <Modal title={`Add to ${plan.goal.name}`} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <label className="field">
          Amount — negative for a withdrawal
          <input autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250.00" inputMode="decimal" />
        </label>
        <label className="field">
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bonus, monthly saving…" />
        </label>
        {cents !== null && plan.requiredMonthlyCents !== null && cents > 0 && (
          <p className="muted small">
            After this, about{' '}
            <strong className="accent">
              {fmt(Math.ceil(Math.max(0, plan.remainingCents - cents) / Math.max(1, plan.monthsRemaining ?? 1)))}/month
            </strong>{' '}
            keeps you on schedule.
          </p>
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

const ICONS = ['target', 'watch', 'bag', 'plane', 'sun', 'diamond', 'home', 'laptop', 'car', 'dining', 'lifebuoy', 'sparkle', 'gift', 'sprout', 'chart'];

function GoalWizard({ d, existing, onClose }: { d: Derived; existing: Goal | null; onClose: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'target');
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <label className="field">
          What are you saving for?
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Rolex, Trip to Japan, House deposit…" />
        </label>

        <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          Icon
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {ICONS.map((i) => (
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
                <Icon name={i} size={19} />
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          Goal type
          <select value={kind} onChange={(e) => setKind(e.target.value as Goal['kind'])}>
            <option value="fixed">Fixed target amount</option>
            <option value="emergencyFund">Emergency fund — sized from my real expenses</option>
          </select>
        </label>

        {kind === 'fixed' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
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
            Months of essential expenses · {emergencyMonths}
            <input type="range" min={3} max={12} value={emergencyMonths} onChange={(e) => setEmergencyMonths(Number(e.target.value))} />
          </label>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <label className="field">
            Target date
            <input type="date" value={noDeadline ? '' : targetDate} disabled={noDeadline} onChange={(e) => setTargetDate(e.target.value)} />
          </label>
          <label className="field">
            Monthly contribution (€)
            <input value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="0" inputMode="decimal" />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={noDeadline} onChange={(e) => setNoDeadline(e.target.checked)} />
          No deadline — save at my own pace
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
          <label className="field">
            Priority
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value) as Goal['priority'])}>
              <option value={1}>High</option>
              <option value={2}>Medium</option>
              <option value={3}>Low</option>
            </select>
          </label>
          <label className="field">
            Essential or luxury
            <select value={essential ? 'e' : 'l'} onChange={(e) => setEssential(e.target.value === 'e')}>
              <option value="e">Essential</option>
              <option value="l">Luxury</option>
            </select>
          </label>
          <label className="field">
            Inflation %/yr
            <input type="number" min={0} max={20} step={0.5} value={inflation} onChange={(e) => setInflation(Number(e.target.value))} />
          </label>
        </div>

        <label className="field">
          Notes
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        {valid && (
          <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 20 }}>
            <div style={{ fontSize: 16, fontWeight: 480, lineHeight: 1.45 }}>
              {preview.requiredMonthlyCents !== null ? (
                <>
                  You need to save <span className="accent">{fmt(preview.requiredMonthlyCents)}/month</span> — or{' '}
                  {fmtWhole(preview.requiredWeeklyCents!)}/week, or {fmt(preview.requiredDailyCents!)}/day.
                </>
              ) : (
                preview.statusMessage
              )}
            </div>
            {preview.effectiveTargetCents !== draft.targetCents && kind === 'fixed' && !noDeadline && (
              <p className="muted small" style={{ marginTop: 8 }}>
                With inflation, the real target by {fmtDate(targetDate)} is {fmt(preview.effectiveTargetCents)}.
              </p>
            )}
            {kind === 'emergencyFund' && (
              <p className="muted small" style={{ marginTop: 8 }}>
                {emergencyMonths} months of your actual essential spending = {fmt(preview.effectiveTargetCents)}, kept up to
                date automatically.
              </p>
            )}
            {funding && funding.cuts.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <div className="eyebrow" style={{ marginBottom: 10 }}>How to fund it from real spending</div>
                {funding.narrative.map((line, i) => (
                  <p key={i} className={i === 0 ? '' : 'muted'} style={{ fontSize: 13.5, marginBottom: 5, fontWeight: i === 0 ? 500 : 400 }}>
                    {line}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn primary" disabled={!valid} style={{ flex: 1 }} onClick={() => { actions.upsertGoal(draft); onClose(); }}>
            {existing ? 'Save changes' : 'Create goal'}
          </button>
          {existing && (
            <button className="btn quiet-danger" onClick={() => { actions.deleteGoal(existing.id); onClose(); }}>
              Delete
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
