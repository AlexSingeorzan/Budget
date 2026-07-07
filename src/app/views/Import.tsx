import { useRef, useState } from 'react';
import { actions } from '../state/store';
import type { Derived } from '../state/derived';
import { Card, Section, Tag } from '../components/ui';
import { Icon } from '../components/icons';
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
      <Section>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Import</div>
        <h1 className="headline" style={{ maxWidth: 720 }}>
          Drop in months — or years — of statements.
        </h1>
        <p className="muted" style={{ marginTop: 10, maxWidth: 620 }}>
          Duplicates are removed, transfers between your own accounts are recognised, and every merchant is categorised
          automatically. Everything stays on this device.
        </p>
      </Section>

      <Section delay={80}>
        <div
          className={`dropzone ${over ? 'over' : ''}`}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void handleFiles(e.dataTransfer.files); }}
        >
          <div style={{ marginBottom: 16 }}><Icon name="upload" size={34} strokeWidth={1.3} /></div>
          <div className="title-lg" style={{ color: 'var(--ink)', fontWeight: 460 }}>
            {busy ? 'Reading files…' : 'Drop bank statements here'}
          </div>
          <div className="small" style={{ marginTop: 6 }}>
            Revolut current & credit · Bank of Ireland · any CSV export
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
      </Section>

      {pending.length > 0 && (
        <Section
          eyebrow="Files"
          delay={0}
          right={
            readyCount > 0 && (
              <button className="btn primary small" onClick={importAll}>
                Import {readyCount} file{readyCount > 1 ? 's' : ''}
              </button>
            )
          }
        >
          <Card>
            <div className="list">
              {pending.map((f, i) => (
                <div className="list-row" key={`${f.name}-${i}`}>
                  <div className="glyph"><Icon name={f.status === 'imported' ? 'check' : f.status === 'failed' ? 'alert' : 'file'} /></div>
                  <div className="grow">
                    <div className="primary">{f.name}</div>
                    <div className="secondary">
                      {f.status === 'imported' && f.result
                        ? `${f.result.added} new · ${f.result.duplicates} duplicates skipped · ${f.result.transfersDetected} transfer pairs linked`
                        : `${f.parsed.bank} · ${f.parsed.transactions.length} transactions found`}
                      {f.parsed.warnings.map((wn, j) => (
                        <div key={j} style={{ color: 'var(--amber-ink)' }}>{wn}</div>
                      ))}
                    </div>
                  </div>
                  {f.status === 'ready' && (
                    <select
                      value={f.accountId}
                      onChange={(e) => setPending((p) => p.map((x, j) => (j === i ? { ...x, accountId: e.target.value } : x)))}
                    >
                      {d.data.accounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  )}
                  {f.status === 'imported' && <Tag accent>done</Tag>}
                </div>
              ))}
            </div>
          </Card>
        </Section>
      )}

      <Section eyebrow="Data" delay={140}>
        <Card>
          <p className="muted" style={{ fontSize: 14.5 }}>
            {d.data.transactions.length.toLocaleString()} transactions on file
            {d.isDemo && ' — demo data; your first real import replaces it'}. Total balance {fmt(d.totalBalanceCents)}.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
            <button className="btn small" onClick={() => actions.loadDemoData()}>Load demo data</button>
            <button className="btn small" onClick={() => actions.redetectTransfers()}>Re-detect transfers</button>
            <button
              className="btn quiet-danger small"
              onClick={() => window.confirm('Delete all transactions, goals and rules on this device?') && actions.clearAllData()}
            >
              Erase everything
            </button>
          </div>
        </Card>
      </Section>
    </>
  );
}
