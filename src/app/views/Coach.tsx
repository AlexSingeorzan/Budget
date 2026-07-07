import type { Derived } from '../state/derived';
import { Card, Section, Tag } from '../components/ui';
import { Icon } from '../components/icons';
import { fmtWhole } from '@core/model/money';
import { fmtDateShort } from '@core/model/dates';
import { monthlyEquivalent } from '@core/recurring/detect';

export function Insights({ d }: { d: Derived }) {
  const lead = d.predictions[0] ?? d.insights[0];

  return (
    <>
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Insights</div>
        <h1 className="headline" style={{ maxWidth: 760 }}>
          {lead ? `${lead.title}.` : 'Import a few months of statements and the coaching begins.'}
        </h1>
        {lead && <p className="muted" style={{ marginTop: 10, maxWidth: 620 }}>{lead.body}</p>}
      </Section>

      {d.predictions.length > 1 && (
        <Section eyebrow="Looking ahead" index="01" delay={80}>
          <Card>
            <div className="list">
              {d.predictions.slice(lead && 'severity' in lead && d.predictions[0] === lead ? 1 : 0).map((p) => (
                <div className="list-row" key={p.id}>
                  <div className="glyph"><Icon name={p.icon} /></div>
                  <div className="grow">
                    <div className="primary">{p.title}</div>
                    <div className="secondary">{p.body}</div>
                  </div>
                  {p.severity === 'good' && <Tag accent>on track</Tag>}
                </div>
              ))}
            </div>
          </Card>
        </Section>
      )}

      {d.insights.length > 0 && (
        <Section eyebrow="Patterns in your spending" index="02" delay={140}>
          <Card>
            <div className="list">
              {d.insights.map((i) => (
                <div className="list-row" key={i.id}>
                  <div className="glyph"><Icon name={i.icon} /></div>
                  <div className="grow">
                    <div className="primary">{i.title}</div>
                    <div className="secondary">{i.body}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </Section>
      )}

      <Section eyebrow="Where money quietly leaks" index="03" delay={200}>
        <Card>
          {d.leaks.length === 0 && <p className="faint small">No leaks found in the last 90 days.</p>}
          <div className="list">
            {d.leaks.map((l) => (
              <div className="list-row" key={l.id}>
                <div className="glyph"><Icon name={l.icon} /></div>
                <div className="grow">
                  <div className="primary">{l.title}</div>
                  <div className="secondary">{l.body}</div>
                </div>
                <span className="amount faint">~{fmtWhole(l.yearlyCostCents)}/yr</span>
              </div>
            ))}
          </div>
        </Card>
      </Section>

      <Section eyebrow={`Subscriptions · ${fmtWhole(d.subscriptions.monthlyTotalCents)} a month`} index="04" delay={260}>
        <Card>
          {d.subscriptions.items.length === 0 && <p className="faint small">No active subscriptions detected.</p>}
          <div className="list">
            {d.subscriptions.items.map((s) => (
              <div className="list-row" key={s.merchant}>
                <div className="grow">
                  <div className="primary" style={{ textTransform: 'capitalize' }}>{s.label.toLowerCase()}</div>
                  <div className="secondary">
                    {s.cadence} · next ~{fmtDateShort(s.nextExpectedDate)}
                    {s.priceChangePct >= 10 && ` · up ${s.priceChangePct}% since you subscribed`}
                  </div>
                </div>
                <span className="amount">{fmtWhole(monthlyEquivalent(s))}/mo</span>
              </div>
            ))}
          </div>
        </Card>
      </Section>
    </>
  );
}
