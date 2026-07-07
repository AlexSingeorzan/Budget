import { useMemo, useState } from 'react';
import type { Derived } from '../state/derived';
import { Card, Section } from '../components/ui';
import { Icon } from '../components/icons';
import { CategoryBars } from '../components/charts';
import { buildMonthlyReview } from '@core/review/monthly';
import { fmt, fmtWhole } from '@core/model/money';
import { fmtDate, lastMonthKeys, monthKeyToLabel } from '@core/model/dates';

export function Review({ d }: { d: Derived }) {
  const availableMonths = useMemo(
    () => [...new Set(d.data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(),
    [d.data.transactions],
  );
  const defaultMonth = lastMonthKeys(d.today, 2)[0];
  const [month, setMonth] = useState(availableMonths.includes(defaultMonth) ? defaultMonth : availableMonths[0] ?? defaultMonth);

  const review = useMemo(
    () => buildMonthlyReview(month, d.data.transactions, d.data.categories, d.data.goals, d.goalPlans, d.recurring),
    [month, d],
  );

  return (
    <>
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Monthly review</div>
        <h1 className="display" style={{ fontSize: 'clamp(34px, 5vw, 54px)' }}>{review.label}</h1>
        <p className="muted" style={{ marginTop: 10 }}>Your financial month, written up automatically.</p>
        <div style={{ display: 'flex', gap: 12, marginTop: 24, flexWrap: 'wrap' }} className="no-print">
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {availableMonths.map((m) => (
              <option key={m} value={m}>{monthKeyToLabel(m)}</option>
            ))}
          </select>
          <button className="btn primary" onClick={() => window.print()}>Export as PDF</button>
        </div>
      </Section>

      <Section delay={80}>
        <div className="object-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          {[
            { label: 'Income', value: fmtWhole(review.incomeCents) },
            { label: 'Spending', value: fmtWhole(review.expenseCents) },
            { label: 'Into savings', value: fmtWhole(review.savedCents) },
            { label: 'Kept', value: review.savingsRatePct !== null ? `${review.savingsRatePct}%` : '—' },
          ].map((s) => (
            <Card key={s.label}>
              <div className="eyebrow">{s.label}</div>
              <div className="money-lg" style={{ marginTop: 12 }}>{s.value}</div>
            </Card>
          ))}
        </div>
      </Section>

      {review.largestPurchase && (
        <Section eyebrow="Largest purchase" index="01" delay={120}>
          <Card>
            <div className="title-lg" style={{ fontWeight: 460 }}>
              {review.largestPurchase.description} — {fmt(review.largestPurchase.amountCents)}
            </div>
            <div className="faint small" style={{ marginTop: 4 }}>{fmtDate(review.largestPurchase.date)}</div>
          </Card>
        </Section>
      )}

      <Section delay={160}>
        <div className="object-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <Card>
            <div className="eyebrow" style={{ marginBottom: 18 }}>What went well</div>
            {review.wins.length === 0 && <p className="faint small">A quiet month.</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14.5 }}>
              {review.wins.map((w, i) => <p key={i}>{w}</p>)}
            </div>
          </Card>
          <Card>
            <div className="eyebrow" style={{ marginBottom: 18 }}>Worth watching</div>
            {review.mistakes.length === 0 && <p className="faint small">Nothing slipped — a clean month.</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14.5 }}>
              {review.mistakes.map((m, i) => <p key={i}>{m}</p>)}
            </div>
          </Card>
        </div>
      </Section>

      <Section eyebrow="Where it went" index="02" delay={200}>
        <Card>
          <CategoryBars
            rows={review.categoryLines.map((l) => ({ label: l.name, icon: l.icon, valueCents: l.spentCents, deltaPct: l.changePct }))}
            maxRows={12}
          />
        </Card>
      </Section>

      <Section eyebrow="Goals & guidance" index="03" delay={240}>
        <div className="object-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <Card>
            {review.goalsReached.length > 0 && (
              <p style={{ fontWeight: 520, marginBottom: 14 }}>Reached: {review.goalsReached.join(', ')}</p>
            )}
            <div className="list">
              {review.goalProgress.map((g) => (
                <div className="list-row" key={g.name}>
                  <div className="glyph"><Icon name={g.icon} /></div>
                  <div className="grow">
                    <div className="primary">{g.name}</div>
                    <div className="secondary">{g.pctComplete}% complete</div>
                  </div>
                  {g.contributedCents !== 0 && <span className="amount in">+{fmtWhole(g.contributedCents)}</span>}
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14.5 }}>
              {review.recommendations.map((r, i) => <p key={i}>{r}</p>)}
            </div>
            <p className="faint small" style={{ marginTop: 20, borderTop: '1px solid var(--hairline)', paddingTop: 14 }}>
              {review.forecast}
            </p>
          </Card>
        </div>
      </Section>
    </>
  );
}
