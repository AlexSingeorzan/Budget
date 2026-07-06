import { actions } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Pill, Stat } from '../components/ui';
import { AreaChart, CategoryBars, MonthlyBars, ProgressRing } from '../components/charts';
import { fmt, fmtWhole } from '@core/model/money';
import { fmtDateShort, monthKey, monthKeyToLabel } from '@core/model/dates';
import { spendByCategoryByMonth } from '@core/analytics/aggregate';

const RING_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)'];

export function Dashboard({ d }: { d: Derived }) {
  const thisMonth = monthKey(d.today);
  const byMonth = spendByCategoryByMonth(d.data.transactions);
  const cur = byMonth.get(thisMonth) ?? new Map<string, number>();
  const prevKey = d.months.length >= 2 ? d.months[d.months.length - 2].month : null;
  const prev = prevKey ? byMonth.get(prevKey) : undefined;
  const categoryRows = d.data.categories
    .filter((c) => c.group !== 'income' && c.group !== 'system' && !c.archived)
    .map((c) => {
      const v = cur.get(c.id) ?? 0;
      const p = prev?.get(c.id) ?? 0;
      return { label: c.name, icon: c.icon, valueCents: v, deltaPct: p > 0 ? Math.round(((v - p) / p) * 100) : null };
    })
    .filter((r) => r.valueCents > 0)
    .sort((a, b) => b.valueCents - a.valueCents);

  // "What is the smartest financial decision I can make today?"
  const smartest =
    d.insights.find((i) => i.severity === 'action') ??
    d.predictions.find((p) => p.severity === 'warn') ??
    d.insights[0];

  const proj = d.monthProjection;
  const lastFull = d.months.length >= 2 ? d.months[d.months.length - 2] : null;
  // Savings transfers count as money kept, not spent.
  const savingsRate = lastFull && lastFull.incomeCents > 0
    ? Math.round(((lastFull.incomeCents - lastFull.expenseCents) / lastFull.incomeCents) * 100)
    : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Good {greeting()}, Alex</h1>
          <p className="page-sub">{new Date().toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        {d.isDemo && (
          <Pill tone="accent">
            Demo data — <button onClick={() => actions.navigate('import')} style={{ all: 'unset', cursor: 'pointer', textDecoration: 'underline' }}>import your statements</button>
          </Pill>
        )}
      </div>

      {smartest && (
        <Card className="hero" title="Smartest move today">
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <div className="icon-bubble" style={{ width: 44, height: 44, fontSize: 22 }}>{smartest.icon}</div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 650, letterSpacing: '-0.01em' }}>{smartest.title}</div>
              <div style={{ color: 'var(--ink-2)', fontSize: 14, marginTop: 4 }}>{'body' in smartest ? smartest.body : ''}</div>
              <button className="btn small" style={{ marginTop: 12 }} onClick={() => actions.navigate('coach')}>
                See all coaching →
              </button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid cols-4" style={{ marginTop: 16 }}>
        <Stat label="Total balance" value={fmtWhole(d.totalBalanceCents)} sub="across all accounts" />
        <Stat
          label="Spent this month"
          value={fmtWhole(proj?.spentSoFarCents ?? 0)}
          sub={proj ? <>projected {fmtWhole(proj.projectedCents)} · normal {fmtWhole(proj.baselineCents)}</> : undefined}
          tone={proj && proj.overUnderCents > Math.max(15_000, proj.baselineCents * 0.1) ? 'down' : undefined}
        />
        <Stat
          label={`Savings rate (${prevKey ? monthKeyToLabel(prevKey).split(' ')[0] : '—'})`}
          value={savingsRate !== null ? `${savingsRate}%` : '—'}
          tone={savingsRate !== null && savingsRate > 0 ? 'up' : undefined}
          sub="of income kept"
        />
        <Stat
          label="Subscriptions"
          value={fmt(d.subscriptions.monthlyTotalCents)}
          sub={`${d.subscriptions.items.length} active · ${fmtWhole(d.subscriptions.monthlyTotalCents * 12)}/year`}
        />
      </div>

      <div style={{ marginTop: 16 }}>
        <Card
          title="Goals"
          right={<button className="btn small" onClick={() => actions.navigate('goals')}>Manage →</button>}
        >
          <div style={{ display: 'flex', gap: 22, overflowX: 'auto', paddingBottom: 4 }}>
            {d.goalPlans.slice(0, 6).map((p, i) => (
              <div key={p.goal.id} style={{ textAlign: 'center', minWidth: 96 }}>
                <ProgressRing pct={p.pctComplete} color={RING_COLORS[i % RING_COLORS.length]}>
                  <span style={{ fontSize: 20 }}>{p.goal.icon}</span>
                </ProgressRing>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>{p.goal.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
                  {Math.round(p.pctComplete)}% · {fmtWhole(p.currentCents)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <Card
          title="Next 60 days — projected balance"
          right={
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
              low {fmtWhole(d.timeline.lowest.balanceCents)} on {fmtDateShort(d.timeline.lowest.date)}
            </span>
          }
        >
          <AreaChart points={d.timeline.series.map((p) => ({ date: p.date, valueCents: p.balanceCents }))} />
        </Card>
        <Card title="Income vs spending">
          <MonthlyBars months={d.months.slice(-6)} />
        </Card>
      </div>

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <Card title={`Spending this month (${monthKeyToLabel(thisMonth)})`}>
          {categoryRows.length > 0 ? (
            <CategoryBars rows={categoryRows} maxRows={7} />
          ) : (
            <div style={{ color: 'var(--ink-3)', fontSize: 13 }}>Nothing spent yet this month.</div>
          )}
        </Card>
        <Card title="Coach highlights" right={<button className="btn small" onClick={() => actions.navigate('coach')}>All →</button>}>
          <div>
            {[...d.predictions.slice(0, 2), ...d.insights.slice(0, 3)].slice(0, 4).map((item) => (
              <div className="row" key={item.id}>
                <div className="icon-bubble">{item.icon}</div>
                <div className="grow">
                  <div className="title">{item.title}</div>
                  <div className="sub">{item.body}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
}
