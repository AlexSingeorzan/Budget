import type { Derived } from '../state/derived';
import { Card, Pill } from '../components/ui';
import { fmtWhole } from '@core/model/money';
import { monthlyEquivalent } from '@core/recurring/detect';
import { fmtDateShort } from '@core/model/dates';

export function Coach({ d }: { d: Derived }) {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Coach</h1>
          <p className="page-sub">Advice, not charts — everything here is computed from your actual statements.</p>
        </div>
      </div>

      <div className="grid cols-2">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="Predictions">
            {d.predictions.length === 0 && <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>Everything looks steady — no surprises ahead.</div>}
            {d.predictions.map((p) => (
              <div className="row" key={p.id}>
                <div className="icon-bubble">{p.icon}</div>
                <div className="grow">
                  <div className="title">{p.title}</div>
                  <div className="sub">{p.body}</div>
                </div>
                <Pill tone={p.severity === 'good' ? 'good' : p.severity === 'warn' ? 'warn' : undefined}>
                  {p.severity === 'good' ? 'On track' : p.severity === 'warn' ? 'Heads up' : 'Info'}
                </Pill>
              </div>
            ))}
          </Card>

          <Card title="Insights">
            {d.insights.length === 0 && <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>Import more statements to unlock insights.</div>}
            {d.insights.map((i) => (
              <div className="row" key={i.id}>
                <div className="icon-bubble">{i.icon}</div>
                <div className="grow">
                  <div className="title">{i.title}</div>
                  <div className="sub">{i.body}</div>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="Spending leaks">
            {d.leaks.length === 0 && <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>No leaks detected in the last 90 days. 🎉</div>}
            {d.leaks.map((l) => (
              <div className="row" key={l.id}>
                <div className="icon-bubble">{l.icon}</div>
                <div className="grow">
                  <div className="title">{l.title}</div>
                  <div className="sub">{l.body}</div>
                </div>
                <Pill tone="bad">~{fmtWhole(l.yearlyCostCents)}/yr</Pill>
              </div>
            ))}
          </Card>

          <Card title={`Subscription audit — ${fmtWhole(d.subscriptions.monthlyTotalCents)}/month`}>
            {d.subscriptions.items.length === 0 && <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>No active subscriptions detected.</div>}
            {d.subscriptions.items.map((s) => (
              <div className="row" key={s.merchant}>
                <div className="icon-bubble">🔁</div>
                <div className="grow">
                  <div className="title">{s.label}</div>
                  <div className="sub">
                    {s.cadence} · next charge ~{fmtDateShort(s.nextExpectedDate)}
                    {s.priceChangePct >= 10 && <span style={{ color: 'var(--warn)' }}> · up {s.priceChangePct}% since you subscribed</span>}
                  </div>
                </div>
                <span className="amount">{fmtWhole(monthlyEquivalent(s))}/mo</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}
