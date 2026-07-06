import { useRef, useState } from 'react';
import { actions } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Pill } from '../components/ui';
import { parseStatementCSV, parseStatementText, type ParsedStatement } from '@core/import/parse';
import { fmt } from '@core/model/money';

interface PendingFile {
  name: string;
  parsed: ParsedStatement;
  accountId: string;
  status: 'ready' | 'imported' | 'failed';
  result?: { added: number; duplicates: number; transfersDetected: number };
}

export function Import({ d }: { d: Derived }) {
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function handleFiles(files: FileList | File[]) {
    setBusy(true);
    const next: PendingFile[] = [];
    for (const file of Array.from(files)) {
      try {
        let parsed: ParsedStatement;
        if (file.name.toLowerCase().endsWith('.csv')) {
          parsed = parseStatementCSV(await file.text());
        } else if (file.name.toLowerCase().endsWith('.pdf')) {
          const { extractPdfText } = await import('@core/import/pdf');
          parsed = parseStatementText(await extractPdfText(await file.arrayBuffer()));
        } else {
          parsed = parseStatementText(await file.text());
        }
        const guess =
          d.data.accounts.find((a) => parsed.bank.toLowerCase().includes(a.institution.toLowerCase().split(' ')[0]))?.id ??
          d.data.accounts[0].id;
        next.push({ name: file.name, parsed, accountId: guess, status: parsed.transactions.length ? 'ready' : 'failed' });
      } catch (err) {
        next.push({
          name: file.name,
          parsed: { bank: '?', accountKind: 'current', currency: 'EUR', transactions: [], warnings: [String(err)] },
          accountId: d.data.accounts[0].id,
          status: 'failed',
        });
      }
    }
    setPending((p) => [...p, ...next]);
    setBusy(false);
  }

  function importAll() {
    setPending((files) =>
      files.map((f) => {
        if (f.status !== 'ready') return f;
        const result = actions.importStatement(f.parsed.transactions, f.accountId, f.name);
        return { ...f, status: 'imported', result };
      }),
    );
  }

  const readyCount = pending.filter((f) => f.status === 'ready').length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Import statements</h1>
          <p className="page-sub">
            Drop in months or years of PDFs and CSVs — duplicates are removed, transfers between your own accounts are
            detected, and everything is categorised automatically.
          </p>
        </div>
      </div>

      <div
        className={`dropzone ${over ? 'over' : ''}`}
        onClick={() => fileInput.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void handleFiles(e.dataTransfer.files); }}
      >
        <div style={{ fontSize: 34, marginBottom: 10 }}>📄</div>
        <div style={{ fontSize: 16, fontWeight: 650, color: 'var(--ink)' }}>
          {busy ? 'Reading files…' : 'Drop bank statements here'}
        </div>
        <div style={{ fontSize: 13, marginTop: 4 }}>
          Revolut (current & credit) · Bank of Ireland · any CSV export — as many files as you like
        </div>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept=".pdf,.csv,.txt"
          style={{ display: 'none' }}
          onChange={(e) => e.target.files && void handleFiles(e.target.files)}
        />
      </div>

      {pending.length > 0 && (
        <Card
          title="Files"
          className="hero"
          right={
            readyCount > 0 && (
              <button className="btn primary small" onClick={importAll}>
                Import {readyCount} file{readyCount > 1 ? 's' : ''}
              </button>
            )
          }
        >
          <div style={{ marginTop: 4 }}>
            {pending.map((f, i) => (
              <div className="row" key={`${f.name}-${i}`}>
                <div className="icon-bubble">{f.status === 'imported' ? '✅' : f.status === 'failed' ? '⚠️' : '📄'}</div>
                <div className="grow">
                  <div className="title">{f.name}</div>
                  <div className="sub">
                    {f.status === 'imported' && f.result
                      ? `Imported ${f.result.added} new · ${f.result.duplicates} duplicates skipped · ${f.result.transfersDetected} transfer pairs linked`
                      : `${f.parsed.bank} · ${f.parsed.transactions.length} transactions found`}
                    {f.parsed.warnings.map((wn, j) => (
                      <div key={j} style={{ color: 'var(--warn)' }}>{wn}</div>
                    ))}
                  </div>
                </div>
                {f.status === 'ready' && (
                  <select value={f.accountId} onChange={(e) => setPending((p) => p.map((x, j) => (j === i ? { ...x, accountId: e.target.value } : x)))}>
                    {d.data.accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                )}
                {f.status === 'imported' && <Pill tone="good">Done</Pill>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <Card title="How it works">
          <ul style={{ fontSize: 13.5, color: 'var(--ink-2)', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <li>Upload the same statement twice — nothing duplicates. Overlapping months merge cleanly.</li>
            <li>Top-ups between your own accounts are matched into transfer pairs and excluded from spending.</li>
            <li>Merchants are auto-categorised (Tesco → Groceries, Circle K → Fuel…). Correct one and the app learns your preference forever.</li>
            <li>All data stays on this device — nothing is uploaded anywhere.</li>
          </ul>
        </Card>
        <Card title="Data">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
            <div style={{ color: 'var(--ink-2)' }}>
              {d.data.transactions.length.toLocaleString()} transactions on file
              {d.isDemo && ' (demo data — your first real import replaces it)'}.
              Total balance {fmt(d.totalBalanceCents)}.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn small" onClick={() => actions.loadDemoData()}>Load demo data</button>
              <button className="btn small" onClick={() => actions.redetectTransfers()}>Re-detect transfers</button>
              <button
                className="btn small danger"
                onClick={() => window.confirm('Delete all transactions, goals and rules on this device?') && actions.clearAllData()}
              >
                Erase everything
              </button>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
