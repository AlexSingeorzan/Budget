import type { ReactNode } from 'react';

export function Card(props: { title?: string; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={`card ${props.className ?? ''}`}>
      {(props.title || props.right) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          {props.title && <h3 className="card-title">{props.title}</h3>}
          {props.right}
        </div>
      )}
      {props.children}
    </section>
  );
}

export function Stat(props: { label: string; value: string; sub?: ReactNode; tone?: 'up' | 'down' }) {
  return (
    <div className="card">
      <div className="stat-label">{props.label}</div>
      <div className={`stat-value ${props.tone ?? ''}`}>{props.value}</div>
      {props.sub && <div className="stat-sub">{props.sub}</div>}
    </div>
  );
}

export function Pill(props: { tone?: 'good' | 'warn' | 'bad' | 'accent'; children: ReactNode }) {
  return <span className={`pill ${props.tone ?? ''}`}>{props.children}</span>;
}

export function Modal(props: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="modal" role="dialog" aria-label={props.title}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h2 style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.01em' }}>{props.title}</h2>
          <button className="btn small" onClick={props.onClose} aria-label="Close">✕</button>
        </div>
        {props.children}
      </div>
    </div>
  );
}

export function EmptyState(props: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
      <div style={{ fontSize: 40, marginBottom: 12 }}>{props.icon}</div>
      <div style={{ fontSize: 17, fontWeight: 650, marginBottom: 6 }}>{props.title}</div>
      <div style={{ color: 'var(--ink-3)', fontSize: 14, maxWidth: 420, margin: '0 auto 16px' }}>{props.body}</div>
      {props.action}
    </div>
  );
}

export function ProgressBar(props: { pct: number; color?: string }) {
  return (
    <div className="bar-track">
      <div
        className="bar-fill"
        style={{ width: `${Math.min(100, Math.max(0, props.pct))}%`, background: props.color }}
      />
    </div>
  );
}
