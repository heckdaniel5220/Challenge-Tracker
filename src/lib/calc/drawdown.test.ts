import { describe, expect, it } from 'vitest';
import { liquidationLevel, simulateDrawdown, type BalanceEvent } from './drawdown';

const ev = (day: string, pnl: number, hh = '15', extra: Partial<BalanceEvent> = {}): BalanceEvent => ({
  time: `${day}T${hh}:00:00Z`,
  sessionDate: day,
  netPnl: pnl,
  contracts: 1,
  ...extra
});

describe('static drawdown', () => {
  it('liquidation level never moves', () => {
    const r = simulateDrawdown(50000, { type: 'static', maxDrawdown: 2000 }, [ev('2026-01-05', 1500), ev('2026-01-06', -3000)]);
    expect(r.liqLevel).toBe(48000);
    expect(r.balance).toBe(48500);
    expect(r.breached).toBe(false);
    expect(r.days.map((d) => d.liqLevel)).toEqual([48000, 48000]);
  });
});

describe('EOD trailing', () => {
  it('trails on end-of-day balance only', () => {
    const r = simulateDrawdown(50000, { type: 'eod', maxDrawdown: 2000 }, [
      ev('2026-01-05', 1500, '14'),
      ev('2026-01-05', -500, '16'),
      ev('2026-01-06', 800)
    ]);
    // EOD day1 = 51000 → liq 49000; day2 EOD 51800 → 49800
    expect(r.days[0].hwm).toBe(51000);
    expect(r.days[0].liqLevel).toBe(49000);
    expect(r.days[1].liqLevel).toBe(49800);
    expect(r.liqLevel).toBe(49800);
  });
  it('intraday peak does not move the level', () => {
    const r = simulateDrawdown(50000, { type: 'eod', maxDrawdown: 2000 }, [ev('2026-01-05', 3000, '14'), ev('2026-01-05', -2900, '16')]);
    expect(r.hwm).toBe(50100);
    expect(r.liqLevel).toBe(48100);
    expect(r.breached).toBe(false);
  });
  it('locks at start + X', () => {
    const r = simulateDrawdown(50000, { type: 'eod', maxDrawdown: 2000, trailingLock: 0 }, [ev('2026-01-05', 1500), ev('2026-01-06', 1500), ev('2026-01-07', 2000)]);
    // HWM 55000 → 53000 but locked at 50000
    expect(r.liqLevel).toBe(50000);
    expect(r.locked).toBe(true);
  });
  it('detects breach', () => {
    const r = simulateDrawdown(50000, { type: 'eod', maxDrawdown: 2000 }, [ev('2026-01-05', 1000), ev('2026-01-06', -2000)]);
    expect(r.breached).toBe(true);
    expect(r.breachDate).toBe('2026-01-06');
  });
});

describe('intraday trailing', () => {
  it('trails after every trade', () => {
    const r = simulateDrawdown(50000, { type: 'intraday', maxDrawdown: 2500 }, [ev('2026-01-05', 3000, '14'), ev('2026-01-05', -2900, '16')]);
    // hwm 53000 → liq 50500; balance 50100 < 50500 → breached
    expect(r.hwm).toBe(53000);
    expect(r.liqLevel).toBe(50500);
    expect(r.breached).toBe(true);
  });
  it('uses MFE peaks for the HWM', () => {
    const r = simulateDrawdown(50000, { type: 'intraday', maxDrawdown: 2500 }, [ev('2026-01-05', 200, '14', { mfe: 1000 })]);
    expect(r.hwm).toBe(51000);
    expect(r.liqLevel).toBe(48500);
  });
  it('uses MAE for breach detection', () => {
    const r = simulateDrawdown(50000, { type: 'intraday', maxDrawdown: 2500 }, [ev('2026-01-05', 100, '14', { mae: 2600 })]);
    expect(r.breached).toBe(true);
  });
  it('stops trailing at the lock (Apex style start + 100)', () => {
    const r = simulateDrawdown(50000, { type: 'intraday', maxDrawdown: 2500, trailingLock: 100 }, [ev('2026-01-05', 2000, '14'), ev('2026-01-05', 2000, '15'), ev('2026-01-06', 3000)]);
    expect(r.hwm).toBe(57000);
    expect(r.liqLevel).toBe(50100);
    expect(r.locked).toBe(true);
    expect(liquidationLevel(50000, 51000, { type: 'intraday', maxDrawdown: 2500, trailingLock: 100 })).toBe(48500);
  });
  it('tracks the daily loss limit', () => {
    const r = simulateDrawdown(50000, { type: 'intraday', maxDrawdown: 2500, dailyLossLimit: 1000 }, [ev('2026-01-05', -600, '14'), ev('2026-01-05', -450, '15'), ev('2026-01-06', -200)]);
    expect(r.dllBreachDates).toEqual(['2026-01-05']);
    expect(r.days[0].netPnl).toBe(-1050);
    expect(r.distance).toBe(1250);
    expect(r.bufferPct).toBeCloseTo(0.5);
  });
});

describe('withdrawals (payouts)', () => {
  it('lower the balance without moving the HWM and are not trading days', () => {
    const r = simulateDrawdown(50000, { type: 'eod', maxDrawdown: 2000, trailingLock: 100 }, [
      ev('2026-01-05', 3000),
      { time: '2026-01-05T23:00:00Z', sessionDate: '2026-01-05', netPnl: -1000, withdrawal: true },
      { time: '2026-01-07T23:00:00Z', sessionDate: '2026-01-07', netPnl: -500, withdrawal: true }
    ]);
    expect(r.balance).toBe(51500);
    expect(r.days[0]).toMatchObject({ netPnl: 3000, withdrawals: 1000, trades: 1, eodBalance: 52000, hwm: 53000 });
    expect(r.days[1]).toMatchObject({ netPnl: 0, trades: 0, withdrawals: 500 });
    expect(r.liqLevel).toBe(50100);
  });
});
