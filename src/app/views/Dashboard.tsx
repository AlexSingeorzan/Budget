import { actions } from '../state/store';
import type { Derived } from '../state/derived';
import { BigMoney, Card, Disclosure, Hairline, Section, Tag } from '../components/ui';
import { CategoryBars, LineChart, Sparkline } from '../components/charts';
import { fmt, fmtWhole } from '@core/model/money';
import { fmtDate, monthKey, monthKeyToLabel } from '@core/model/dates';
import { spendByCategoryByMonth } from '@core/analytics/aggregate';

export function Overview({ d }: { d: Derived }) {
  const proj = d.monthProjection;
  const lastFull = d.months.length >= 2 ? d.months[d.months.length - 2] : null;
  const savingsRate = lastFull && lastFull.incomeCents > 0
    ? Math.round(((lastFull.incomeCents - lastFull.expenseCents) / lastFull.incomeCents) * 100)
    : null;

  let monthSentence: string | null = null;
  if (proj && proj.daysElapsed >= 3 && proj.baselineCents > 0) {
    const diff = proj.projectedCents - proj.baselineCents;
    monthSentence =
      Math.abs(diff) < Math.max(10_000, proj.baselineCents * 0.05)
        ? `This month is tracking normally — ${fmtWhole(proj.spentSoFarCents)} spent so far.`
        : diff > 0
          ? `You're trending ${fmtWhole(diff)} above a normal month.`
          : `You're trending ${fmtWhole(-diff)} below a normal month — nicely done.`;
  }

  const smartest =
    d.insights.find((i) => i.severity === 'action') ??
    d.predictions.find((p) => p.severity === 'warn') ??
    d.insights[0] ??
    d.predictions[0];

  const onTrack = d.goalPlans.filter((p) => p.complete || p.onTrack !== false).length;
  const goalsSentence =
    d.goalPlans.length === 0
      ? 'No goals yet.'
      : onTrack === d.goalPlans.length
        ? 'On track for every goal.'
        : `On track for ${onTrack} of ${d.goalPlans.length}.`;
  const avgProgress = d.goalPlans.length
    ? d.goalPlans.reduce((s, p) => s + p.pctComplete, 0) / d.goalPlans.length
    : 0;

  const thisMonth = monthKey(d.today);
  const byMonth = spendByCategoryByMonth(d.data.transactions);
  const cur = byMonth.get(thisMonth) ?? new Map<string, number>();
  const prev = lastFull ? byMonth.get(lastFull.month) : undefined;
  const categoryRows = d.data.categories
    .filter((c) => c.group !== 'income' && c.group !== 'system' && c.group !== 'savings' && !c.archived)
    .map((c) => {
      const v = cur.get(c.id) ?? 0;
      const p = prev?.get(c.id) ?? 0;
      return { label: c.name, icon: c.icon, valueCents: v, deltaPct: p > 0 ? Math.round(((v - p) / p) * 100) : null };
    })
    .filter((r) => r.valueCents > 0)
    .sort((a, b) => b.valueCents - a.valueCents);

  const spendTrend = d.months.slice(-7).map((m) => m.expenseCents);

  return (
    <>
      {/* The room you walk into — bare typography in the light, no frame. */}
      <section className="reveal">
        <div className="eyebrow" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
          Total balance {d.isDemo && <Tag accent>demo data</Tag>}
        </div>
        <BigMoney cents={d.totalBalanceCents} />
        {monthSentence && (
          <p className="headline muted" style={{ marginTop: 28, maxWidth: 720, fontWeight: 320 }}>{monthSentence}</p>
        )}
      </section>

      {/* One thought. Not twelve widgets. */}
      {smartest && (
        <Section eyebrow="Worth your attention" index="01" delay={120}>
          <h2 className="headline" style={{ maxWidth: 800 }}>{smartest.title}.</h2>
          <p className="muted" style={{ marginTop: 14, maxWidth: 640, fontSize: 16 }}>{smartest.body}</p>
          <button className="link" style={{ marginTop: 22 }} onClick={() => actions.navigate('coach')}>
            Explore insights →
          </button>
        </Section>
      )}

      {/* One beautiful visual. */}
      <Section
        eyebrow="The next sixty days"
        index="02"
        delay={200}
        right={<button className="link" onClick={() => actions.navigate('timeline')}>Timeline →</button>}
      >
        <Card className="pad-lg">
          <LineChart
            points={d.timeline.series.map((p) => ({ date: p.date, valueCents: p.balanceCents }))}
            low={{ date: d.timeline.lowest.date, valueCents: d.timeline.lowest.balanceCents }}
            height={250}
          />
          <p className="faint small" style={{ marginTop: 22 }}>
            Lowest point {fmt(d.timeline.lowest.balanceCents)} on {fmtDate(d.timeline.lowest.date)} · ending near{' '}
            {fmtWhole(d.timeline.endBalanceCents)}
          </p>
        </Card>
      </Section>

      {/* Three objects. One idea each. */}
      <Section eyebrow="At a glance" index="03" delay={280}>
        <div className="object-row">
          <Card lift onClick={() => actions.navigate('goals')}>
            <div className="eyebrow">Goals</div>
            <div className="title-lg" style={{ margin: '18px 0 24px', fontWeight: 420 }}>{goalsSentence}</div>
            <Hairline pct={avgProgress} />
            <div className="faint small" style={{ marginTop: 14 }}>{Math.round(avgProgress)}% of the way, overall</div>
          </Card>

          <Card lift onClick={() => actions.navigate('review')}>
            <div className="eyebrow">Kept last month</div>
            <div className="money-lg" style={{ margin: '14px 0 6px' }}>
              {savingsRate !== null ? `${savingsRate}%` : '—'}
            </div>
            <div className="faint small">
              {lastFull ? `of ${monthKeyToLabel(lastFull.month).split(' ')[0]}'s income` : 'of income'}
            </div>
            <div style={{ marginTop: 20 }}><Sparkline values={spendTrend} /></div>
          </Card>

          <Card lift onClick={() => actions.navigate('coach')}>
            <div className="eyebrow">Subscriptions</div>
            <div className="money-lg" style={{ margin: '14px 0 6px' }}>{fmt(d.subscriptions.monthlyTotalCents)}</div>
            <div className="faint small">
              a month · {d.subscriptions.items.length} active · {fmtWhole(d.subscriptions.monthlyTotalCents * 12)} a year
            </div>
          </Card>
        </div>
      </Section>

      {/* Complexity, folded away until asked for. */}
      {categoryRows.length > 0 && (
        <Section eyebrow="This month" index="04" delay={340}>
          <Card>
            <Disclosure
              summary={
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span className="title-lg" style={{ fontWeight: 440 }}>Spending by category</span>
                  <span className="faint small">{fmtWhole(proj?.spentSoFarCents ?? 0)} so far</span>
                </div>
              }
            >
              <div style={{ marginTop: 30 }}>
                <CategoryBars rows={categoryRows} maxRows={9} />
              </div>
            </Disclosure>
          </Card>
        </Section>
      )}
    </>
  );
}
