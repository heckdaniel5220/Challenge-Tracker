import { describe, expect, it } from 'vitest';
import { adx, aggregate, analyze, applyTick, ema, type Bar } from './trend';

const T0 = Date.UTC(2026, 11, 15, 15, 0); // Tue 10:00 ET, inside session
function series(n: number, step: number, noise = 0): Bar[] {
  const out: Bar[] = [];
  let p = 21000;
  for (let i = 0; i < n; i++) {
    const o = p;
    p += step + (i % 2 ? noise : -noise);
    out.push({ t: T0 + i * 60000, o, h: Math.max(o, p) + 1, l: Math.min(o, p) - 1, c: p, v: 100 });
  }
  return out;
}

function chop(n: number): Bar[] {
  const out: Bar[] = [];
  let prev = 21000;
  for (let i = 0; i < n; i++) {
    const p = 21000 + 8 * Math.sin(i / 7) + 5 * Math.sin(i / 23);
    out.push({ t: T0 + i * 60000, o: prev, h: Math.max(prev, p) + 6, l: Math.min(prev, p) - 6, c: p, v: 100 });
    prev = p;
  }
  return out;
}

describe('trend', () => {
  it('ema converges to a constant', () => {
    const e = ema(new Array(100).fill(5), 10);
    expect(e[99]).toBeCloseTo(5);
  });
  it('aggregates 1m into 5m aligned bars', () => {
    const a = aggregate(series(10, 1), 5);
    expect(a).toHaveLength(2);
    expect(a[0].v).toBe(500);
    expect(a[0].t % 300000).toBe(0);
  });
  it('adx is high and +DI dominates in a steady uptrend', () => {
    const r = adx(series(80, 2), 14);
    expect(r.plusDI).toBeGreaterThan(r.minusDI);
    expect(r.adx).toBeGreaterThan(25);
  });
  it('classifies up, down and sideways markets', () => {
    expect(analyze(series(900, 1.5)).bias).toBe('LONG');
    expect(analyze(series(900, -1.5)).bias).toBe('SHORT');
    const up = analyze(series(900, 1.5));
    expect(up.label).toBe('Starker Aufwärtstrend');
    expect(up.agree).toBe(true);
    for (const n of [880, 890, 900, 910, 920]) expect(analyze(chop(n)).label).not.toMatch(/Stark/);
    expect(analyze(series(900, 0, 3)).bias).toBe('NEUTRAL');
  });
  it('applyTick updates the current minute and opens new ones', () => {
    let b = series(3, 1);
    const last = b[2];
    b = applyTick(b, last.c + 10, last.t + 30000, 5);
    expect(b).toHaveLength(3);
    expect(b[2].h).toBe(last.c + 10);
    expect(b[2].v).toBe(105);
    b = applyTick(b, 1, last.t + 60000);
    expect(b).toHaveLength(4);
    expect(b[3].o).toBe(1);
  });
});
