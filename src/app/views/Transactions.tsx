import { useMemo, useState } from 'react';
import { actions } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Section, Tag } from '../components/ui';
import { Icon } from '../components/icons';
import { fmtSigned } from '@core/model/money';
import { fmtDateShort, monthKey, monthKeyToLabel } from '@core/model/dates';
import type { Transaction } from '@core/model/types';

const PAGE = 100;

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
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Transactions</div>
        <h1 className="headline">
          {d.data.transactions.length.toLocaleString()} movements, every one understood.
        </h1>
        {uncategorised > 0 && (
          <p className="muted" style={{ marginTop: 10 }}>
            <button className="link" onClick={() => setFilterCat('uncategorized')}>
              {uncategorised} still need a category →
            </button>
          </p>
        )}
        <div style={{ display: 'flex', gap: 12, marginTop: 26, flexWrap: 'wrap' }}>
          <div className="search-pill">
            <span className="faint" style={{ display: 'inline-flex' }}><Icon name="search" size={17} /></span>
            <input placeholder="Search merchants" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">Everything</option>
              <option value="uncategorized">Uncategorised</option>
              <option value="transfers">Internal transfers</option>
              {d.data.categories
                .filter((c) => !c.archived && c.group !== 'system')
                .map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
            </select>
          </div>
        </div>
      </Section>

      <Section delay={80}>
        <Card>
          {visible.length === 0 && <p className="faint small" style={{ textAlign: 'center', padding: 24 }}>Nothing matches.</p>}
          {visible.map((t) => {
            const mk = monthKey(t.date);
            const header = mk !== lastMonth ? <div className="date-label">{monthKeyToLabel(mk)}</div> : null;
            lastMonth = mk;
            return (
              <div key={t.id}>
                {header}
                <Row t={t} d={d} />
              </div>
            );
          })}
          {filtered.length > limit && (
            <div style={{ textAlign: 'center', paddingTop: 22 }}>
              <button className="btn small" onClick={() => setLimit((l) => l + PAGE)}>
                Show more · {(filtered.length - limit).toLocaleString()} remaining
              </button>
            </div>
          )}
        </Card>
      </Section>
    </>
  );
}

function Row({ t, d }: { t: Transaction; d: Derived }) {
  const cat = d.data.categories.find((c) => c.id === t.categoryId);
  const account = d.data.accounts.find((a) => a.id === t.accountId);
  return (
    <div className="list-row">
      <div className="glyph"><Icon name={t.isTransfer ? 'swap' : cat?.icon ?? 'circle'} /></div>
      <div className="grow">
        <div className="primary">{t.description}</div>
        <div className="secondary">
          {fmtDateShort(t.date)} · {account?.name}
          {t.categorySource === 'learned' && !t.isTransfer && ' · learned'}
        </div>
      </div>
      {t.isTransfer ? (
        <Tag>transfer</Tag>
      ) : (
        <select
          value={t.categoryId ?? 'uncategorized'}
          onChange={(e) => actions.setTransactionCategory(t.id, e.target.value)}
          style={{
            fontSize: 12.5,
            padding: '7px 10px',
            maxWidth: 168,
            background: 'transparent',
            boxShadow: 'none',
            color: t.categoryId === 'uncategorized' ? 'var(--amber-ink)' : 'var(--ink-3)',
          }}
        >
          {d.data.categories
            .filter((c) => !c.archived)
            .map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
        </select>
      )}
      <span className={`amount ${t.amountCents > 0 && !t.isTransfer ? 'in' : ''}`} style={{ width: 92, textAlign: 'right', opacity: t.isTransfer ? 0.5 : 1 }}>
        {fmtSigned(t.amountCents)}
      </span>
      <button
        className="btn ghost small"
        title={t.isTransfer ? 'Not a transfer' : 'Mark as internal transfer'}
        onClick={() => actions.toggleTransfer(t.id)}
      >
        <Icon name="swap" size={15} />
      </button>
    </div>
  );
}
