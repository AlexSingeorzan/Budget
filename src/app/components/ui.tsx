import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fmt, fmtWhole } from '@core/model/money';
import { Icon } from './icons';

/** An editorial section: a numbered Swiss label with a hairline rule, then room. */
export function Section(props: {
  eyebrow?: string;
  index?: string;
  right?: ReactNode;
  children: ReactNode;
  delay?: number;
}) {
  return (
    <section className="section reveal" style={props.delay ? { animationDelay: `${props.delay}ms` } : undefined}>
      {props.eyebrow && (
        <div className="section-label">
          <span className="eyebrow">
            {props.index && <span className="idx">{props.index}</span>}
            {props.eyebrow}
          </span>
          <span className="rule" />
          {props.right}
        </div>
      )}
      {!props.eyebrow && props.right && <div className="section-head">{props.right}</div>}
      {props.children}
    </section>
  );
}

/** A manufactured glass object floating in the light. */
export function Card(props: { children: ReactNode; className?: string; lift?: boolean; onClick?: () => void }) {
  return (
    <div className={`object ${props.lift ? 'lift' : ''} ${props.className ?? ''}`} onClick={props.onClick}>
      {props.children}
    </div>
  );
}

export function Tag(props: { accent?: boolean; cobalt?: boolean; children: ReactNode }) {
  return <span className={`chip ${props.accent ? 'warm' : ''} ${props.cobalt ? 'cobalt' : ''}`}>{props.children}</span>;
}

export function Modal(props: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="modal" role="dialog" aria-label={props.title}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <h2 className="title-lg">{props.title}</h2>
          <button className="btn ghost small" onClick={props.onClose} aria-label="Close"><Icon name="x" size={16} /></button>
        </div>
        {props.children}
      </div>
    </div>
  );
}

/** Complexity unfolds only when asked for. */
export function Disclosure(props: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  return (
    <div>
      <div
        onClick={() => setOpen((o) => !o)}
        style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14 }}
        role="button"
        aria-expanded={open}
      >
        <span className={`chevron ${open ? 'open' : ''}`} style={{ display: 'inline-flex' }}>
          <Icon name="chevron" size={16} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>{props.summary}</div>
      </div>
      {open && <div className="disclosure-body">{props.children}</div>}
    </div>
  );
}

/** A thin filament of warm light. */
export function Hairline(props: { pct: number; neutral?: boolean }) {
  const pct = Math.min(100, Math.max(0, props.pct));
  return (
    <div className="meter-track">
      <div className={`meter-fill ${props.neutral ? 'neutral' : ''}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Numbers that arrive, softly. */
export function useCountUp(target: number, durationMs = 1100): number {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const first = useRef(true);
  useEffect(() => {
    const from = first.current ? 0 : fromRef.current;
    first.current = false;
    fromRef.current = target;
    if (from === target) { setValue(target); return; }
    let raf: number;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

export function BigMoney(props: { cents: number; className?: string; whole?: boolean }) {
  const v = useCountUp(props.cents);
  return <div className={props.className ?? 'display'}>{props.whole === false ? fmt(v) : fmtWhole(v)}</div>;
}

export function EmptyState(props: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <Card className="pad-lg">
      <div style={{ textAlign: 'center', padding: '24px 0' }}>
        <div style={{ marginBottom: 16, color: 'var(--ink-3)' }}><Icon name={props.icon} size={40} strokeWidth={1.2} /></div>
        <div className="title-lg" style={{ marginBottom: 10 }}>{props.title}</div>
        <div className="muted" style={{ maxWidth: 400, margin: '0 auto 22px', fontSize: 14.5 }}>{props.body}</div>
        {props.action}
      </div>
    </Card>
  );
}
