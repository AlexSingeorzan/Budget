import type { Derived } from '../state/derived';
import { Card, Pill, Stat } from '../components/ui';
import { AreaChart } from '../components/charts';
import { fmtSigned, fmtWhole } from '@core/model/money';
import { fmtDate, fmtDateShort } from '@core/model/dates';

export function Timeline({ d }: { d: Derived }) {
  const tl = d.timeline;
  const byDate = new Map<string, typeof tl.events>();
  for (const e of tl.events) {
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }
  const days = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Cash flow</h1>
          <p className="page-sub">The next 60 days of your money — salary, bills, subscriptions and savings, projected.</p>
        </div>
      </div>

      <div className="grid cols-3">
        <Stat label="Balance today" value={fmtWhole(tl.startBalanceCents)} />
        <Stat
          label="Lowest point"
          value={fmtWhole(tl.lowest.balanceCents)}
          sub={`on ${fmtDate(tl.lowest.date)}`}
          tone={tl.lowest.balanceCents < 0 ? 'down' : undefined}
        />
        <Stat label="Projected in 60 days" value={fmtWhole(tl.endBalanceCents)} tone={tl.endBalanceCents > tl.startBalanceCents ? 'up' : 'down'} />
      </div>

      <div style={{ marginTop: 16 }}>
        <Card title="Projected balance">
          <AreaChart points={tl.series.map((p) => ({ date: p.date, valueCents: p.balanceCents }))} height={210} />
        </Card>
      </div>

      {tl.upcomingLarge.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <Card title="Large expenses ahead">
            {tl.upcomingLarge.map((e, i) => (
              <div className="row" key={i}>
                <div className="icon-bubble">{e.icon}</div>
                <div className="grow">
                  <div className="title">{e.label}</div>
                  <div className="sub">{fmtDate(e.date)}</div>
                </div>
                <span className="amount">{fmtSigned(e.amountCents)}</span>
              </div>
            ))}
          </Card>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <Card title="Upcoming events">
          {days.length === 0 && (
            <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>
              No recurring payments detected yet — import a few months of statements so patterns emerge.
            </div>
          )}
          {days.map(([date, events]) => (
            <div key={date}>
              <div className="month-header">{fmtDateShort(date)}</div>
              {events.map((e, i) => (
                <div className="row" key={i}>
                  <div className="icon-bubble">{e.icon}</div>
                  <div className="grow">
                    <div className="title">{e.label}</div>
                    <div className="sub">{e.kind}</div>
                  </div>
                  {e.kind === 'saving' && <Pill tone="accent">Goal</Pill>}
                  <span className={`amount ${e.amountCents > 0 ? 'up' : ''}`}>{fmtSigned(e.amountCents)}</span>
                </div>
              ))}
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
