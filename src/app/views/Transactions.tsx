import { useMemo, useState } from 'react';
import { actions } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Pill } from '../components/ui';
import { fmtSigned } from '@core/model/money';
import { fmtDateShort, monthKey, monthKeyToLabel } from '@core/model/dates';
import type { Transaction } from '@core/model/types';

const PAGE = 120;

export function Transactions({ d }: { d: Derived }) {
  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return [...d.data.transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((t) => {
        if (filterCat === 'uncategorized' && !(t.categoryId === 'uncategorized' && !t.isTransfer)) return false;
        else if (filterCat === 'transfers' && !t.isTransfer) return false;
        else if (filterCat !== 'all' && filterCat !== 'uncategorized' && filterCat !== 'transfers' && t.categoryId !== filterCat) return false;
        if (q && !t.description.toLowerCase().includes(q) && !t.merchant.includes(q)) return false;
        return true;
      });
  }, [d.data.transactions, query, filterCat]);

  const visible = filtered.slice(0, limit);
  const uncategorised = d.data.transactions.filter((t) => t.categoryId === 'uncategorized' && !t.isTransfer).length;

  let lastMonth = '';

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Transactions</h1>
          <p className="page-sub">
            {d.data.transactions.length.toLocaleString()} on record
            {uncategorised > 0 && <> · <button onClick={() => setFilterCat('uncategorized')} style={{ all: 'unset', cursor: 'pointer', color: 'var(--warn)' }}>{uncategorised} need a category</button></>}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="Search merchants…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 200 }} />
          <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="all">All categories</option>
            <option value="uncategorized">Uncategorised</option>
            <option value="transfers">Internal transfers</option>
            {d.data.categories
              .filter((c) => !c.archived && c.group !== 'system')
              .map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
          </select>
        </div>
      </div>

      <Card>
        {visible.length === 0 && <div style={{ color: 'var(--ink-3)', padding: 20, textAlign: 'center' }}>No transactions match.</div>}
        {visible.map((t) => {
          const mk = monthKey(t.date);
          const header = mk !== lastMonth ? <div className="month-header">{monthKeyToLabel(mk)}</div> : null;
          lastMonth = mk;
          return (
            <div key={t.id}>
              {header}
              <Row t={t} d={d} />
            </div>
          );
        })}
        {filtered.length > limit && (
          <div style={{ textAlign: 'center', paddingTop: 14 }}>
            <button className="btn small" onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({(filtered.length - limit).toLocaleString()} remaining)
            </button>
          </div>
        )}
      </Card>
    </>
  );
}

function Row({ t, d }: { t: Transaction; d: Derived }) {
  const cat = d.data.categories.find((c) => c.id === t.categoryId);
  const account = d.data.accounts.find((a) => a.id === t.accountId);
  return (
    <div className="row">
      <div className="icon-bubble">{t.isTransfer ? '🔄' : cat?.icon ?? '❓'}</div>
      <div className="grow">
        <div className="title">{t.description}</div>
        <div className="sub">
          {fmtDateShort(t.date)} · {account?.name}
          {t.categorySource === 'learned' && !t.isTransfer && ' · learned'}
        </div>
      </div>
      {t.isTransfer ? (
        <Pill>Transfer</Pill>
      ) : (
        <select
          value={t.categoryId ?? 'uncategorized'}
          onChange={(e) => actions.setTransactionCategory(t.id, e.target.value)}
          style={{ fontSize: 12.5, padding: '5px 8px', maxWidth: 170, borderColor: t.categoryId === 'uncategorized' ? 'var(--warn)' : undefined }}
        >
          {d.data.categories
            .filter((c) => !c.archived)
            .map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
        </select>
      )}
      <span className={`amount ${t.amountCents > 0 && !t.isTransfer ? 'up' : ''}`} style={{ width: 92, textAlign: 'right', opacity: t.isTransfer ? 0.55 : 1 }}>
        {fmtSigned(t.amountCents)}
      </span>
      <button
        className="btn small"
        title={t.isTransfer ? 'Not a transfer' : 'Mark as internal transfer'}
        onClick={() => actions.toggleTransfer(t.id)}
        style={{ opacity: 0.7 }}
      >
        🔄
      </button>
    </div>
  );
}
