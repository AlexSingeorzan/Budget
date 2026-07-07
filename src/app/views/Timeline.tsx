import type { Derived } from '../state/derived';
import { Card, Section, Tag } from '../components/ui';
import { Icon } from '../components/icons';
import { LineChart } from '../components/charts';
import { fmt, fmtSigned, fmtWhole } from '@core/model/money';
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
  const direction = tl.endBalanceCents >= tl.startBalanceCents ? 'grows to' : 'settles at';

  return (
    <>
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Timeline</div>
        <h1 className="headline" style={{ maxWidth: 760 }}>
          From {fmtWhole(tl.startBalanceCents)} today, your balance {direction}{' '}
          {fmtWhole(tl.endBalanceCents)} in sixty days.
        </h1>
        <p className="muted" style={{ marginTop: 10 }}>
          Lowest point {fmt(tl.lowest.balanceCents)} on {fmtDate(tl.lowest.date)}.
        </p>
      </Section>

      <Section delay={80}>
        <Card className="pad-lg">
          <LineChart
            points={tl.series.map((p) => ({ date: p.date, valueCents: p.balanceCents }))}
            low={{ date: tl.lowest.date, valueCents: tl.lowest.balanceCents }}
            height={250}
          />
        </Card>
      </Section>

      {tl.upcomingLarge.length > 0 && (
        <Section eyebrow="Worth knowing about" index="01" delay={140}>
          <Card>
            <div className="list">
              {tl.upcomingLarge.map((e, i) => (
                <div className="list-row" key={i}>
                  <div className="glyph"><Icon name={e.icon} /></div>
                  <div className="grow">
                    <div className="primary">{e.label}</div>
                    <div className="secondary">{fmtDate(e.date)}</div>
                  </div>
                  <span className="amount">{fmtSigned(e.amountCents)}</span>
                </div>
              ))}
            </div>
          </Card>
        </Section>
      )}

      <Section eyebrow="Every expected movement" index="02" delay={200}>
        <Card>
          {days.length === 0 && (
            <p className="faint small">No recurring payments detected yet — import a few months of statements so patterns emerge.</p>
          )}
          {days.map(([date, events]) => (
            <div key={date}>
              <div className="date-label">{fmtDateShort(date)}</div>
              <div className="list">
                {events.map((e, i) => (
                  <div className="list-row" key={i}>
                    <div className="glyph"><Icon name={e.icon} /></div>
                    <div className="grow">
                      <div className="primary">{e.label}</div>
                    </div>
                    {e.kind === 'saving' && <Tag accent>goal</Tag>}
                    <span className={`amount ${e.amountCents > 0 ? 'in' : ''}`}>{fmtSigned(e.amountCents)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Card>
      </Section>
    </>
  );
}
