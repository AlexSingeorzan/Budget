import { useRef, useState } from 'react';
import { fmtWhole } from '@core/model/money';
import { fmtDateShort, monthKeyToLabel } from '@core/model/dates';

/* SVG charts, hand-rolled: thin marks, hairline grid, hover tooltips,
   series colors from the validated dark palette in theme.css. */

const S1 = 'var(--series-1)';
const S2 = 'var(--series-2)';

interface Pt {
  x: number;
  y: number;
}

function useTooltip() {
  const [tip, setTip] = useState<{ x: number; y: number; label: string; value: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  return { tip, setTip, ref };
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) return [min];
  const span = max - min;
  const step = Math.pow(10, Math.floor(Math.log10(span / count)));
  const err = span / count / step;
  const mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
  const s = mult * step;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / s) * s; v <= max; v += s) ticks.push(v);
  return ticks;
}

/** Balance projection / trend area chart with crosshair + tooltip. */
export function AreaChart(props: {
  points: Array<{ date: string; valueCents: number }>;
  height?: number;
  markers?: Array<{ date: string; label: string }>;
}) {
  const { tip, setTip, ref } = useTooltip();
  const [hover, setHover] = useState<number | null>(null);
  const h = props.height ?? 180;
  const w = 620;
  const pad = { l: 46, r: 10, t: 10, b: 22 };
  const pts = props.points;
  if (pts.length < 2) return <div style={{ color: 'var(--ink-3)', fontSize: 13 }}>Not enough data yet.</div>;

  const values = pts.map((p) => p.valueCents);
  const min = Math.min(...values, 0);
  const max = Math.max(...values);
  const range = max - min || 1;
  const px = (i: number) => pad.l + (i / (pts.length - 1)) * (w - pad.l - pad.r);
  const py = (v: number) => pad.t + (1 - (v - min) / range) * (h - pad.t - pad.b);
  const coords: Pt[] = pts.map((p, i) => ({ x: px(i), y: py(p.valueCents) }));
  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1].x},${h - pad.b} L${coords[0].x},${h - pad.b} Z`;
  const ticks = niceTicks(min, max);

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: '100%', display: 'block' }}
        onMouseLeave={() => { setHover(null); setTip(null); }}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const fx = ((e.clientX - rect.left) / rect.width) * w;
          const i = Math.max(0, Math.min(pts.length - 1, Math.round(((fx - pad.l) / (w - pad.l - pad.r)) * (pts.length - 1))));
          setHover(i);
          setTip({
            x: (coords[i].x / w) * rect.width,
            y: (coords[i].y / h) * rect.height,
            label: fmtDateShort(pts[i].date),
            value: fmtWhole(pts[i].valueCents),
          });
        }}
      >
        <defs>
          <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={S1} stopOpacity="0.28" />
            <stop offset="100%" stopColor={S1} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={py(t)} y2={py(t)} stroke="var(--grid)" strokeWidth="1" />
            <text x={pad.l - 8} y={py(t) + 3.5} textAnchor="end" className="axis-label">{fmtWhole(t)}</text>
          </g>
        ))}
        <path d={area} fill="url(#area-fill)" />
        <path d={line} fill="none" stroke={S1} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {[0, Math.floor(pts.length / 2), pts.length - 1].map((i) => (
          <text key={i} x={px(i)} y={h - 6} textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'} className="axis-label">
            {fmtDateShort(pts[i].date)}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={coords[hover].x} x2={coords[hover].x} y1={pad.t} y2={h - pad.b} stroke="var(--border-strong)" strokeWidth="1" />
            <circle cx={coords[hover].x} cy={coords[hover].y} r="4" fill={S1} stroke="var(--surface)" strokeWidth="2" />
          </g>
        )}
      </svg>
      {tip && (
        <div className="chart-tooltip" style={{ left: tip.x, top: tip.y }}>
          <div className="tt-label">{tip.label}</div>
          <div style={{ fontWeight: 650 }}>{tip.value}</div>
        </div>
      )}
    </div>
  );
}

/** Income vs spending grouped bars per month (two series, legend + hover). */
export function MonthlyBars(props: {
  months: Array<{ month: string; incomeCents: number; expenseCents: number }>;
  height?: number;
}) {
  const { tip, setTip, ref } = useTooltip();
  const h = props.height ?? 190;
  const w = 620;
  const pad = { l: 46, r: 10, t: 12, b: 24 };
  const data = props.months;
  if (data.length === 0) return <div style={{ color: 'var(--ink-3)', fontSize: 13 }}>No data yet.</div>;
  const max = Math.max(...data.flatMap((d) => [d.incomeCents, d.expenseCents]), 1);
  const ticks = niceTicks(0, max, 3);
  const slot = (w - pad.l - pad.r) / data.length;
  const barW = Math.min(16, slot * 0.28);
  const py = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--ink-2)', marginBottom: 6 }}>
        <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: S2, marginRight: 5 }} />Income</span>
        <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: S1, marginRight: 5 }} />Spending</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', display: 'block' }} onMouseLeave={() => setTip(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={py(t)} y2={py(t)} stroke="var(--grid)" strokeWidth="1" />
            <text x={pad.l - 8} y={py(t) + 3.5} textAnchor="end" className="axis-label">{fmtWhole(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.l + slot * i + slot / 2;
          const bars = [
            { v: d.incomeCents, color: S2, label: 'Income', x: cx - barW - 1 },
            { v: d.expenseCents, color: S1, label: 'Spending', x: cx + 1 },
          ];
          return (
            <g key={d.month}>
              {bars.map((b) => (
                <rect
                  key={b.label}
                  x={b.x}
                  y={py(b.v)}
                  width={barW}
                  height={Math.max(0, h - pad.b - py(b.v))}
                  rx="3"
                  fill={b.color}
                  onMouseMove={(e) => {
                    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                    setTip({
                      x: ((b.x + barW / 2) / w) * rect.width,
                      y: (py(b.v) / h) * rect.height,
                      label: `${monthKeyToLabel(d.month)} · ${b.label}`,
                      value: fmtWhole(b.v),
                    });
                  }}
                  onMouseLeave={() => setTip(null)}
                />
              ))}
              <text x={cx} y={h - 7} textAnchor="middle" className="axis-label">
                {monthKeyToLabel(d.month).slice(0, 3)}
              </text>
            </g>
          );
        })}
        <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke="var(--border-strong)" strokeWidth="1" />
      </svg>
      {tip && (
        <div className="chart-tooltip" style={{ left: tip.x, top: tip.y }}>
          <div className="tt-label">{tip.label}</div>
          <div style={{ fontWeight: 650 }}>{tip.value}</div>
        </div>
      )}
    </div>
  );
}

/** Horizontal category bars — single hue, direct labels, no legend needed. */
export function CategoryBars(props: {
  rows: Array<{ label: string; icon: string; valueCents: number; deltaPct?: number | null }>;
  maxRows?: number;
}) {
  const rows = props.rows.slice(0, props.maxRows ?? 8);
  const max = Math.max(...rows.map((r) => r.valueCents), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map((r) => (
        <div key={r.label} title={`${r.label}: ${fmtWhole(r.valueCents)}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
            <span style={{ fontWeight: 550 }}>{r.icon} {r.label}</span>
            <span style={{ color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
              {fmtWhole(r.valueCents)}
              {r.deltaPct != null && Math.abs(r.deltaPct) >= 5 && (
                <span className={r.deltaPct > 0 ? 'down' : 'up'} style={{ marginLeft: 6, fontSize: 11.5 }}>
                  {r.deltaPct > 0 ? '▲' : '▼'}{Math.abs(r.deltaPct)}%
                </span>
              )}
            </span>
          </div>
          <div className="bar-track" style={{ height: 8 }}>
            <div className="bar-fill" style={{ width: `${(r.valueCents / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Goal progress ring. */
export function ProgressRing(props: { pct: number; size?: number; color?: string; children?: React.ReactNode }) {
  const size = props.size ?? 74;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, props.pct));
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} role="img" aria-label={`${Math.round(pct)}% complete`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={props.color ?? S1}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 0.7s cubic-bezier(0.2,0.8,0.2,1)' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size > 60 ? 14 : 11, fontWeight: 700 }}>
        {props.children ?? `${Math.round(pct)}%`}
      </div>
    </div>
  );
}
