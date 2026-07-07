import { useRef, useState } from 'react';
import { fmtWhole } from '@core/model/money';
import { fmtDateShort, monthKeyToLabel } from '@core/model/dates';
import { Icon } from './icons';

/* Charts recede into the material: one thin warm stroke, soft gradients,
   whispered labels, no axis furniture. Everything else is monochrome. */

function useTooltip() {
  const [tip, setTip] = useState<{ x: number; y: number; label: string; value: string; sub?: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  return { tip, setTip, ref };
}

function smoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 3) return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** The hero line — projected balance, drawn softly on mount. */
export function LineChart(props: {
  points: Array<{ date: string; valueCents: number }>;
  height?: number;
  low?: { date: string; valueCents: number };
}) {
  const { tip, setTip, ref } = useTooltip();
  const [hover, setHover] = useState<number | null>(null);
  const h = props.height ?? 220;
  const w = 920;
  const pad = { l: 8, r: 8, t: 30, b: 32 };
  const pts = props.points;
  if (pts.length < 2) return <div className="faint small">Not enough history yet.</div>;

  const values = pts.map((p) => p.valueCents);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const px = (i: number) => pad.l + (i / (pts.length - 1)) * (w - pad.l - pad.r);
  const py = (v: number) => pad.t + (1 - (v - min) / range) * (h - pad.t - pad.b);
  const coords = pts.map((p, i) => ({ x: px(i), y: py(p.valueCents) }));
  const line = smoothPath(coords);
  const area = `${line} L${coords[coords.length - 1].x},${h - pad.b} L${coords[0].x},${h - pad.b} Z`;
  const lowIdx = props.low ? pts.findIndex((p) => p.date === props.low!.date) : -1;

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
          <linearGradient id="hero-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-line)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--chart-line)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke="var(--hairline)" strokeWidth="1" />
        <path className="fade-late" d={area} fill="url(#hero-fill)" />
        <path className="draw-line" d={line} fill="none" stroke="var(--chart-line)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {[0, Math.floor(pts.length / 2), pts.length - 1].map((i) => (
          <text key={i} x={px(i)} y={h - 10} textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'} className="axis-label">
            {fmtDateShort(pts[i].date)}
          </text>
        ))}
        <text x={pad.l} y={py(max) - 9} textAnchor="start" className="axis-label">{fmtWhole(max)}</text>

        {lowIdx > 0 && (
          <g className="fade-late">
            <circle cx={coords[lowIdx].x} cy={coords[lowIdx].y} r="4" fill="var(--panel-fill)" stroke="var(--chart-line)" strokeWidth="2" />
          </g>
        )}
        {hover !== null && (
          <g>
            <line x1={coords[hover].x} x2={coords[hover].x} y1={pad.t} y2={h - pad.b} stroke="var(--hairline-2)" strokeWidth="1" />
            <circle cx={coords[hover].x} cy={coords[hover].y} r="5" fill="var(--chart-line)" stroke="var(--panel-fill)" strokeWidth="2.5" />
          </g>
        )}
      </svg>
      {tip && (
        <div className="chart-tooltip" style={{ left: tip.x, top: tip.y }}>
          <div className="tt-label">{tip.label}</div>
          <div style={{ fontWeight: 560 }}>{tip.value}</div>
        </div>
      )}
    </div>
  );
}

/** Monthly spending — slim monochrome bars; the current month wears the warm accent. */
export function SpendBars(props: {
  months: Array<{ month: string; incomeCents: number; expenseCents: number; savingsCents: number }>;
  height?: number;
}) {
  const { tip, setTip, ref } = useTooltip();
  const h = props.height ?? 170;
  const w = 920;
  const pad = { l: 8, r: 8, t: 18, b: 30 };
  const data = props.months;
  if (data.length === 0) return <div className="faint small">No data yet.</div>;
  const max = Math.max(...data.map((d) => d.expenseCents), 1);
  const slot = (w - pad.l - pad.r) / data.length;
  const barW = Math.min(28, slot * 0.42);
  const py = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', display: 'block' }} onMouseLeave={() => setTip(null)}>
        <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke="var(--hairline)" strokeWidth="1" />
        {data.map((d, i) => {
          const cx = pad.l + slot * i + slot / 2;
          const isCurrent = i === data.length - 1;
          return (
            <g key={d.month}>
              <rect
                x={cx - barW / 2}
                y={py(d.expenseCents)}
                width={barW}
                height={Math.max(2, h - pad.b - py(d.expenseCents))}
                rx={barW / 2.6}
                fill={isCurrent ? 'var(--chart-line)' : 'var(--chart-neutral)'}
                onMouseMove={(e) => {
                  const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setTip({
                    x: (cx / w) * rect.width,
                    y: (py(d.expenseCents) / h) * rect.height,
                    label: monthKeyToLabel(d.month),
                    value: `${fmtWhole(d.expenseCents)} spent`,
                    sub: `${fmtWhole(d.incomeCents)} in · ${fmtWhole(d.savingsCents)} saved`,
                  });
                }}
              />
              <text x={cx} y={h - 10} textAnchor="middle" className="axis-label">
                {monthKeyToLabel(d.month).slice(0, 3)}
              </text>
            </g>
          );
        })}
      </svg>
      {tip && (
        <div className="chart-tooltip" style={{ left: tip.x, top: tip.y }}>
          <div className="tt-label">{tip.label}</div>
          <div style={{ fontWeight: 560 }}>{tip.value}</div>
          {tip.sub && <div className="tt-label" style={{ marginTop: 2 }}>{tip.sub}</div>}
        </div>
      )}
    </div>
  );
}

/** A whisper of a trend, for object cards. */
export function Sparkline(props: { values: number[]; width?: number; height?: number }) {
  const w = props.width ?? 150;
  const h = props.height ?? 38;
  const vs = props.values;
  if (vs.length < 2) return null;
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const range = max - min || 1;
  const pts = vs.map((v, i) => ({ x: (i / (vs.length - 1)) * (w - 4) + 2, y: 3 + (1 - (v - min) / range) * (h - 6) }));
  return (
    <svg width={w} height={h} style={{ display: 'block' }}>
      <path d={smoothPath(pts)} fill="none" stroke="var(--chart-neutral)" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="2.75" fill="var(--chart-line)" />
    </svg>
  );
}

/** Quiet horizontal magnitude bars with direct labels. */
export function CategoryBars(props: {
  rows: Array<{ label: string; icon: string; valueCents: number; deltaPct?: number | null }>;
  maxRows?: number;
}) {
  const rows = props.rows.slice(0, props.maxRows ?? 8);
  const max = Math.max(...rows.map((r) => r.valueCents), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {rows.map((r) => (
        <div key={r.label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 14.5, marginBottom: 8 }}>
            <span style={{ fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 9 }}>
              <Icon name={r.icon} size={15} className="faint" />{r.label}
            </span>
            <span className="muted" style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13.5 }}>
              {fmtWhole(r.valueCents)}
              {r.deltaPct != null && Math.abs(r.deltaPct) >= 5 && (
                <span className="faint" style={{ marginLeft: 8, fontSize: 12 }}>
                  {r.deltaPct > 0 ? '↑' : '↓'} {Math.abs(r.deltaPct)}%
                </span>
              )}
            </span>
          </div>
          <div className="meter-track">
            <div className="meter-fill neutral" style={{ width: `${(r.valueCents / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
