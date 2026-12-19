import { describe, expect, it } from 'vitest';
import { isRth, parseYahoo, proxied } from './free';

describe('free market data', () => {
  it('builds proxy urls', () => {
    expect(proxied('', 'https://x.y/z')).toBe('https://x.y/z');
    expect(proxied('https://p.workers.dev/', 'https://x.y/z?a=1')).toBe('https://p.workers.dev/?url=https%3A%2F%2Fx.y%2Fz%3Fa%3D1');
    expect(proxied('https://p/?q={url}', 'https://a')).toBe('https://p/?q=https%3A%2F%2Fa');
  });
  it('parses yahoo charts and skips null bars', () => {
    const r = parseYahoo({
      chart: {
        result: [{ meta: { regularMarketPrice: 21010, exchangeDataDelayedBy: 10 }, timestamp: [60, 120, 180], indicators: { quote: [{ open: [1, null, 3], high: [2, null, 4], low: [0.5, null, 2], close: [1.5, null, 3.5], volume: [10, null, null] }] } }]
      }
    });
    expect(r.bars).toHaveLength(2);
    expect(r.bars[1]).toEqual({ t: 180000, o: 3, h: 4, l: 2, c: 3.5, v: 0 });
    expect(r.delayMin).toBe(10);
    expect(r.price).toBe(21010);
  });
  it('detects regular trading hours in New York', () => {
    expect(isRth(Date.UTC(2026, 11, 15, 15, 0))).toBe(true); // Tue 10:00 ET
    expect(isRth(Date.UTC(2026, 11, 15, 22, 0))).toBe(false); // 17:00 ET
    expect(isRth(Date.UTC(2026, 11, 19, 15, 0))).toBe(false); // Saturday
  });
});
