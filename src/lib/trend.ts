import { tradingDay } from './calc/time';

/** One OHLCV bar; t = bar open time in ms (UTC). */
export interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
  return out;
}

/** Wilder's ADX with +DI / -DI. Returns NaN until enough data. */
export function adx(bars: Bar[], period = 14): { adx: number; plusDI: number; minusDI: number } {
  if (bars.length < period * 2 + 1) return { adx: NaN, plusDI: NaN, minusDI: NaN };
  let tr = 0, pdm = 0, mdm = 0;
  const dxs: number[] = [];
  let pdi = 0, mdi = 0;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], p = bars[i - 1];
    const up = b.h - p.h, down = p.l - b.l;
    const curPdm = up > down && up > 0 ? up : 0;
    const curMdm = down > up && down > 0 ? down : 0;
    const curTr = Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c));
    if (i <= period) {
      tr += curTr; pdm += curPdm; mdm += curMdm;
      if (i < period) continue;
    } else {
      tr = tr - tr / period + curTr;
      pdm = pdm - pdm / period + curPdm;
      mdm = mdm - mdm / period + curMdm;
    }
    pdi = tr ? (100 * pdm) / tr : 0;
    mdi = tr ? (100 * mdm) / tr : 0;
    dxs.push(pdi + mdi ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0);
  }
  let a = dxs.slice(0, period).reduce((s, x) => s + x, 0) / period;
  for (let i = period; i < dxs.length; i++) a = (a * (period - 1) + dxs[i]) / period;
  return { adx: a, plusDI: pdi, minusDI: mdi };
}

/** Session VWAP (CME session from 18:00 ET) over the session of the last bar. */
export function sessionVwap(bars: Bar[]): number {
  if (!bars.length) return NaN;
  const day = tradingDay(bars[bars.length - 1].t);
  let pv = 0, vol = 0;
  for (let i = bars.length - 1; i >= 0 && tradingDay(bars[i].t) === day; i--) {
    const b = bars[i];
    const tp = (b.h + b.l + b.c) / 3;
    const v = b.v || 1;
    pv += tp * v;
    vol += v;
  }
  return vol ? pv / vol : NaN;
}

/** Aggregate 1-minute bars into N-minute bars aligned to the clock. */
export function aggregate(bars: Bar[], minutes: number): Bar[] {
  if (minutes <= 1) return bars;
  const ms = minutes * 60000;
  const out: Bar[] = [];
  for (const b of bars) {
    const t = Math.floor(b.t / ms) * ms;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, b.h);
      last.l = Math.min(last.l, b.l);
      last.c = b.c;
      last.v += b.v;
    } else out.push({ ...b, t });
  }
  return out;
}

export type SignalVal = -1 | 0 | 1;
export interface TfTrend {
  minutes: number;
  close: number;
  ema9: number;
  ema21: number;
  ema50: number;
  vwap: number;
  adx: number;
  plusDI: number;
  minusDI: number;
  atr: number;
  slope: number; // EMA21 change over 5 bars, in points
  signals: { label: string; value: SignalVal; detail: string }[];
  score: number; // -5..5
  enough: boolean;
}

const sgn = (x: number, dead = 0): SignalVal => (x > dead ? 1 : x < -dead ? -1 : 0);

/** Wilder ATR of the last bar. */
export function atr(bars: Bar[], period = 14): number {
  if (bars.length < 2) return NaN;
  let a = NaN;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], p = bars[i - 1];
    const tr = Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c));
    a = Number.isNaN(a) ? tr : i <= period ? (a * (i - 1) + tr) / i : (a * (period - 1) + tr) / period;
  }
  return a;
}
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '–');

export function timeframeTrend(bars1m: Bar[], minutes: number): TfTrend {
  const bars = aggregate(bars1m, minutes);
  const closes = bars.map((b) => b.c);
  const e9 = ema(closes, 9), e21 = ema(closes, 21), e50 = ema(closes, 50);
  const n = bars.length;
  const close = closes[n - 1] ?? NaN;
  const ema9 = e9[n - 1] ?? NaN, ema21 = e21[n - 1] ?? NaN, ema50 = e50[n - 1] ?? NaN;
  const slope = n > 5 ? e21[n - 1] - e21[n - 6] : 0;
  const vwap = sessionVwap(bars1m);
  const d = adx(bars, 14);
  const a = atr(bars, 14);
  const dz = Number.isFinite(a) ? a : 0; // dead zones scale with volatility
  const stack: SignalVal = ema9 > ema21 && ema21 > ema50 ? 1 : ema9 < ema21 && ema21 < ema50 ? -1 : 0;
  const signals = [
    { label: 'Kurs vs. EMA 21', value: sgn(close - ema21, 0.25 * dz), detail: `${f2(close)} / ${f2(ema21)}` },
    { label: 'EMA 9/21/50', value: stack, detail: stack === 1 ? 'bullisch gestaffelt' : stack === -1 ? 'bärisch gestaffelt' : 'gemischt' },
    { label: 'EMA-21-Steigung', value: sgn(slope, 0.3 * dz), detail: `${slope >= 0 ? '+' : ''}${f2(slope)} Pkt / 5 Bars` },
    { label: '+DI vs. −DI', value: Number.isFinite(d.plusDI) ? sgn(d.plusDI - d.minusDI, 5) : 0, detail: `${f2(d.plusDI)} / ${f2(d.minusDI)}` },
    { label: 'Kurs vs. Session-VWAP', value: Number.isFinite(vwap) ? sgn(close - vwap, 0.25 * dz) : 0, detail: `${f2(close)} / ${f2(vwap)}` }
  ] as TfTrend['signals'];
  return { minutes, close, atr: a, ema9, ema21, ema50, vwap, adx: d.adx, plusDI: d.plusDI, minusDI: d.minusDI, slope, signals, score: signals.reduce((s, x) => s + x.value, 0), enough: n >= 55 };
}

export type TrendLabel = 'Starker Aufwärtstrend' | 'Aufwärtstrend' | 'Seitwärts' | 'Abwärtstrend' | 'Starker Abwärtstrend';
export interface TrendResult {
  tfs: TfTrend[];
  /** -100..100 */
  score: number;
  label: TrendLabel;
  bias: 'LONG' | 'SHORT' | 'NEUTRAL';
  /** average ADX of the timeframes that have it */
  strength: number;
  agree: boolean;
}

export const labelFor = (score: number): TrendLabel =>
  score >= 60 ? 'Starker Aufwärtstrend' : score >= 20 ? 'Aufwärtstrend' : score <= -60 ? 'Starker Abwärtstrend' : score <= -20 ? 'Abwärtstrend' : 'Seitwärts';
export const biasFor = (score: number): TrendResult['bias'] => (score >= 20 ? 'LONG' : score <= -20 ? 'SHORT' : 'NEUTRAL');

export const TF_WEIGHTS: Record<number, number> = { 1: 1, 5: 2, 15: 3 };

export function analyze(bars1m: Bar[], tfs = [1, 5, 15]): TrendResult {
  const res = tfs.map((m) => timeframeTrend(bars1m, m));
  const wSum = tfs.reduce((s, m) => s + (TF_WEIGHTS[m] ?? 1), 0);
  // each timeframe counts by weight and is damped by its own trend strength (ADX < 25)
  const tfDamp = (r: TfTrend) => (Number.isFinite(r.adx) ? Math.min(1, Math.max(0.3, r.adx / 25)) : 1);
  const raw = res.reduce((s, r) => s + r.score * (TF_WEIGHTS[r.minutes] ?? 1) * tfDamp(r), 0) / (5 * wSum);
  const adxs = res.map((r) => r.adx).filter(Number.isFinite);
  const strength = adxs.length ? adxs.reduce((s, x) => s + x, 0) / adxs.length : NaN;
  const score = Math.round(raw * 100);
  const label = labelFor(score);
  const signs = res.map((r) => Math.sign(r.score));
  return { tfs: res, score, label, bias: biasFor(score), strength, agree: signs.every((s) => s === signs[0] && s !== 0) };
}

/** Apply a live price to the 1m series: update the current minute or start a new bar. */
export function applyTick(bars: Bar[], price: number, ts: number, volume = 0): Bar[] {
  const t = Math.floor(ts / 60000) * 60000;
  const last = bars[bars.length - 1];
  if (last && last.t === t) {
    const nb = { ...last, h: Math.max(last.h, price), l: Math.min(last.l, price), c: price, v: last.v + volume };
    return [...bars.slice(0, -1), nb];
  }
  if (last && t < last.t) return bars;
  return [...bars, { t, o: price, h: price, l: price, c: price, v: volume }].slice(-2000);
}
