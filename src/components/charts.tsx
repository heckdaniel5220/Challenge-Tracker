import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money, money0, type Ccy } from '../lib/format';
import { formatDateDe } from '../lib/calc/time';

export const SERIES = { s1: 'rgb(var(--fg))', s2: 'rgb(var(--muted))', s3: 'rgb(var(--muted))', s4: '#d28e05' };
export const POS = 'rgb(var(--pos))';
export const NEG = 'rgb(var(--neg))';
const axis = { stroke: 'rgb(var(--muted))', fontSize: 10.5, fontFamily: '"Geist Mono", monospace', tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="2 4" vertical={false} />;
const tooltipStyle = {
  contentStyle: { background: 'rgb(var(--bg))', border: '1px solid rgb(var(--line))', borderRadius: 3, fontSize: 12, fontFamily: '"Geist Mono", monospace', color: 'rgb(var(--fg))', boxShadow: '0 12px 32px rgba(0,0,0,.6)' },
  labelStyle: { color: 'rgb(var(--muted))' },
  itemStyle: { color: 'rgb(var(--fg))' },
  cursor: { stroke: 'rgb(var(--muted))', strokeDasharray: '3 3', fill: 'rgb(var(--panel2))', fillOpacity: 0.5 }
};
const legend = <Legend wrapperStyle={{ fontSize: 11.5, color: 'rgb(var(--muted))', paddingTop: 6 }} iconType="plainline" />;

export function CumulativeCashflowChart({ data, ccy }: { data: { date: string; costs: number; income: number; net: number }[]; ccy: Ccy }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" {...axis} tickFormatter={(d) => formatDateDe(d).slice(0, 6)} minTickGap={30} />
        <YAxis {...axis} tickFormatter={(v) => money0(v, ccy)} width={72} />
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDateDe(String(d))} formatter={(v: number) => money(v, ccy)} />
        {legend}
        <ReferenceLine y={0} stroke="rgb(var(--muted))" strokeOpacity={0.5} />
        <Area type="stepAfter" dataKey="income" name="Payouts/Refunds kum." stroke={POS} fill={POS} fillOpacity={0.08} strokeWidth={1.5} />
        <Area type="stepAfter" dataKey="costs" name="Kosten kum." stroke={NEG} fill={NEG} fillOpacity={0.08} strokeWidth={1.5} />
        <Line type="stepAfter" dataKey="net" name="Netto" stroke="rgb(var(--fg))" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function SignedBarChart({ data, ccy, height = 240, layout = 'horizontal' }: { data: { name: string; value: number }[]; ccy: Ccy; height?: number; layout?: 'horizontal' | 'vertical' }) {
  const vertical = layout === 'vertical';
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={layout} margin={{ top: 8, right: 12, left: vertical ? 8 : 0, bottom: 0 }}>
        {vertical ? <CartesianGrid stroke="rgb(var(--line))" strokeOpacity={0.6} horizontal={false} /> : grid}
        {vertical ? (
          <>
            <XAxis type="number" {...axis} tickFormatter={(v) => money0(v, ccy)} />
            <YAxis type="category" dataKey="name" {...axis} width={130} />
          </>
        ) : (
          <>
            <XAxis dataKey="name" {...axis} interval={0} />
            <YAxis {...axis} tickFormatter={(v) => money0(v, ccy)} width={72} />
          </>
        )}
        <Tooltip {...tooltipStyle} formatter={(v: number) => money(v, ccy)} />
        <ReferenceLine {...(vertical ? { x: 0 } : { y: 0 })} stroke="rgb(var(--muted))" strokeOpacity={0.6} />
        <Bar dataKey="value" name="Netto" radius={2} maxBarSize={28}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.value >= 0 ? POS : NEG} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MonthlyChart({ data, ccy }: { data: { month: string; costs: number; income: number }[]; ccy: Ccy }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
        {grid}
        <XAxis dataKey="month" {...axis} />
        <YAxis {...axis} tickFormatter={(v) => money0(v, ccy)} width={72} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => money(v, ccy)} />
        {legend}
        <Bar dataKey="costs" name="Kosten" fill={NEG} fillOpacity={0.85} radius={[2, 2, 0, 0]} maxBarSize={22} />
        <Bar dataKey="income" name="Payouts/Refunds" fill={POS} fillOpacity={0.85} radius={[2, 2, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function EquityChart({ data, height = 280 }: { data: { date: string; balance: number; liq: number; hwm: number }[]; height?: number }) {
  if (!data.length) return <div className="py-10 text-center text-sm text-muted">Keine Trades</div>;
  const min = Math.min(...data.map((d) => Math.min(d.balance, d.liq)));
  const max = Math.max(...data.map((d) => Math.max(d.balance, d.hwm)));
  const pad = (max - min) * 0.08 || 100;
  const step = niceStep((max - min + 2 * pad) / 5);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" {...axis} tickFormatter={(d) => formatDateDe(d).slice(0, 6)} minTickGap={30} />
        <YAxis {...axis} domain={[Math.floor((min - pad) / step) * step, Math.ceil((max + pad) / step) * step]} tickCount={6} allowDecimals={false} tickFormatter={(v) => money0(v)} width={78} />
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDateDe(String(d))} formatter={(v: number) => money(v)} />
        {legend}
        <Line type="linear" dataKey="balance" name="EOD-Balance" stroke="rgb(var(--fg))" strokeWidth={1.75} dot={false} activeDot={{ r: 4, stroke: 'rgb(var(--bg))', strokeWidth: 2 }} />
        <Line type="stepAfter" dataKey="hwm" name="HWM" stroke="rgb(var(--muted))" strokeWidth={1} strokeDasharray="3 3" dot={false} />
        <Line type="stepAfter" dataKey="liq" name="Liquidation" stroke={NEG} strokeWidth={1.5} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DailyPnlBars({ data, ccy = 'USD' }: { data: { date: string; pnl: number }[]; ccy?: Ccy }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" {...axis} tickFormatter={(d) => formatDateDe(d).slice(0, 6)} minTickGap={30} />
        <YAxis {...axis} tickFormatter={(v) => money0(v, ccy)} width={68} />
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDateDe(String(d))} formatter={(v: number) => money(v, ccy)} />
        <ReferenceLine y={0} stroke="rgb(var(--muted))" strokeOpacity={0.6} />
        <Bar dataKey="pnl" name="Tages-PnL" radius={1} maxBarSize={12}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.pnl >= 0 ? POS : NEG} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SparkArea({ data }: { data: { v: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={40}>
      <AreaChart data={data}>
        <Area dataKey="v" stroke={SERIES.s1} fill={SERIES.s1} fillOpacity={0.15} strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
