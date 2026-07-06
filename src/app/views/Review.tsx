import { useMemo, useState } from 'react';
import type { Derived } from '../state/derived';
import { Card, Stat } from '../components/ui';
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
      <div className="page-head">
        <div>
          <h1 className="page-title">Monthly review — {review.label}</h1>
          <p className="page-sub">Your financial month, written up automatically.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }} className="no-print">
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {availableMonths.map((m) => (
              <option key={m} value={m}>{monthKeyToLabel(m)}</option>
            ))}
          </select>
          <button className="btn primary" onClick={() => window.print()}>Export PDF</button>
        </div>
      </div>

      <div className="grid cols-4">
        <Stat label="Income" value={fmtWhole(review.incomeCents)} />
        <Stat label="Spending" value={fmtWhole(review.expenseCents)} />
        <Stat label="Put into savings" value={fmtWhole(review.savedCents)} tone={review.savedCents > 0 ? 'up' : undefined} />
        <Stat
          label="Savings rate"
          value={review.savingsRatePct !== null ? `${review.savingsRatePct}%` : '—'}
          sub="income kept, incl. savings transfers"
          tone={review.savingsRatePct !== null && review.savingsRatePct > 0 ? 'up' : 'down'}
        />
      </div>

      {review.largestPurchase && (
        <div style={{ marginTop: 16 }}>
          <Card title="Largest purchase">
            <div style={{ fontSize: 16, fontWeight: 650 }}>
              {review.largestPurchase.description} — {fmt(review.largestPurchase.amountCents)}
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink-3)' }}>{fmtDate(review.largestPurchase.date)}</div>
          </Card>
        </div>
      )}

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <Card title="✅ Wins">
          {review.wins.length === 0 && <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>A quiet month.</div>}
          <ul style={{ paddingLeft: 4, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            {review.wins.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </Card>
        <Card title="⚠️ Watch-outs">
          {review.mistakes.length === 0 && <div style={{ color: 'var(--ink-3)', fontSize: 13.5 }}>Nothing slipped — clean month.</div>}
          <ul style={{ paddingLeft: 4, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            {review.mistakes.map((m, i) => <li key={i}>{m}</li>)}
          </ul>
        </Card>
      </div>

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <Card title="Spending by category">
          <CategoryBars
            rows={review.categoryLines.map((l) => ({ label: l.name, icon: l.icon, valueCents: l.spentCents, deltaPct: l.changePct }))}
            maxRows={12}
          />
        </Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="Goals">
            {review.goalsReached.length > 0 && (
              <div style={{ fontSize: 14, fontWeight: 650, marginBottom: 8 }}>Reached: {review.goalsReached.join(', ')} 🎉</div>
            )}
            {review.goalProgress.map((g) => (
              <div className="row" key={g.name}>
                <div className="icon-bubble">{g.icon}</div>
                <div className="grow">
                  <div className="title">{g.name}</div>
                  <div className="sub">{g.pctComplete}% complete</div>
                </div>
                {g.contributedCents !== 0 && <span className="amount up">+{fmtWhole(g.contributedCents)}</span>}
              </div>
            ))}
          </Card>
          <Card title="Recommendations">
            <ul style={{ paddingLeft: 4, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
              {review.recommendations.map((r, i) => <li key={i}>💡 {r}</li>)}
            </ul>
            <div style={{ fontSize: 13, color: 'var(--ink-3)', marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <strong>Forecast:</strong> {review.forecast}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
