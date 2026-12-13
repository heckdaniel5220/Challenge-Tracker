import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import { autoMap, PRESETS } from './presets';
import { convertRows, isDuplicate } from './convert';
import { buildTrade } from '../../db/repo';
import { DEFAULT_INSTRUMENTS } from '../calc/instruments';
import type { Trade } from '../../db/types';

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const run = (id: string, csv: string, accountMap: Record<string, string> = {}) => {
  const p = preset(id);
  const { headers, rows } = parseCsv(csv);
  const mapping = autoMap(p, headers);
  return convertRows(rows, { preset: p, mapping, timezone: p.timezone, dateOrder: p.dateOrder, defaultAccountId: 'ACC', accountMap });
};

describe('Tradovate performance', () => {
  const csv = `symbol,_priceFormat,_priceFormatType,_tickSize,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp,duration
MNQZ6,-2,0,0.25,111,112,2,21000.25,21010.75,$42.00,11/10/2026 15:31:05,11/10/2026 15:40:00,8min 55sec
NQZ6,-2,0,0.25,114,113,1,21005.00,21010.00,$100.00,11/10/2026 16:02:00,11/10/2026 16:01:00,1min`;
  it('derives direction from timestamps and maps prices', () => {
    const r = run('tradovate-performance', csv);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    const [a, b] = r.rows.map((x) => x.input);
    expect(a).toMatchObject({ direction: 'Long', contracts: 2, entryPrice: 21000.25, exitPrice: 21010.75, importedGross: 42, entryTime: '2026-11-10T14:31:05.000Z' });
    expect(b).toMatchObject({ direction: 'Short', entryPrice: 21010, exitPrice: 21005, importedGross: 100 });
    const t = buildTrade({ ...b, accountId: 'ACC' }, DEFAULT_INSTRUMENTS);
    expect(t.rootSymbol).toBe('NQ');
    expect(t.grossPnl).toBe(100);
    expect(t.flagged).toBe(false);
  });
});

describe('Tradovate fills (FIFO)', () => {
  const csv = `Fill ID,Account,B/S,Contract,Quantity,Price,Timestamp,Status
1,APEX-1,Buy,MNQZ6,1,21000,11/10/2026 15:00:00,Filled
2,APEX-1,Buy,MNQZ6,1,21001,11/10/2026 15:00:02,Filled
3,APEX-1,Sell,MNQZ6,2,21011,11/10/2026 15:05:00,Filled
4,APEX-1,Sell,MNQZ6,1,21020,11/10/2026 15:06:00,Canceled
5,APEX-2,Sell,MESZ6,1,6000,11/10/2026 15:00:00,Filled`;
  it('merges fills, maps accounts and reports open positions', () => {
    const r = run('tradovate-fills', csv, { 'APEX-1': 'A1' });
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].input).toMatchObject({ accountId: 'A1', direction: 'Long', contracts: 2, entryPrice: 21000.5, exitPrice: 21011 });
    expect(r.openPositions).toHaveLength(1);
    const t = buildTrade({ ...r.rows[0].input, accountId: 'A1' }, DEFAULT_INSTRUMENTS);
    expect(t.grossPnl).toBe(42);
  });
});

describe('Rithmic order history', () => {
  const csv = `Account,Status,Buy/Sell,Qty Filled,Order Number,Symbol,Avg Fill Price,Update Time
LT-1,Filled,S,2,9001,NQZ6,21050.00,2026-11-10 09:00:00
LT-1,Filled,B,1,9002,NQZ6,21040.00,2026-11-10 09:10:00
LT-1,Filled,B,1,9003,NQZ6,21045.00,2026-11-10 09:12:00`;
  it('handles short scale-out in Chicago time', () => {
    const r = run('rithmic-orders', csv);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].input).toMatchObject({ direction: 'Short', contracts: 2, entryPrice: 21050, exitPrice: 21042.5, entryTime: '2026-11-10T15:00:00.000Z' });
  });
});

describe('NinjaTrader trades', () => {
  const csv = `Trade number,Instrument,Account,Strategy,Market pos.,Qty,Entry price,Exit price,Entry time,Exit time,Entry name,Exit name,Profit,Cum. net profit,Commission,MAE,MFE
1,MES 12-26,Sim101,,Short,3,6010.25,6005.25,11/10/2026 3:31:05 PM,11/10/2026 3:45:00 PM,Entry,Exit,$75.00,$75.00,$2.28,$15.00,$90.00`;
  it('parses NinjaTrader instrument format and AM/PM times', () => {
    const r = run('ninjatrader-trades', csv);
    expect(r.rows[0].input).toMatchObject({ direction: 'Short', contracts: 3, entryPrice: 6010.25, importedGross: 75, commission: 2.28, mae: 15, mfe: 90 });
    const t = buildTrade({ ...r.rows[0].input, accountId: 'X' }, DEFAULT_INSTRUMENTS);
    expect(t.rootSymbol).toBe('MES');
    expect(t.netPnl).toBe(72.72);
  });
});

describe('ProjectX trades', () => {
  it('parses offsets and assigns evening trades to the next day', () => {
    const r = run('projectx-trades', `Id,ContractName,EnteredAt,ExitedAt,EntryPrice,ExitPrice,Fees,PnL,Size,Type
77,CON.F.US.MNQ.Z26,2026-11-10T23:15:00+00:00,2026-11-10T23:20:00+00:00,21000,21004,0.74,16,2,Long`);
    expect(r.errors).toEqual([]);
    const t = buildTrade({ ...r.rows[0].input, accountId: 'X' }, DEFAULT_INSTRUMENTS);
    expect(t.sessionDate).toBe('2026-11-11');
    expect(t.grossPnl).toBe(16);
    expect(t.netPnl).toBe(15.26);
  });
});

describe('duplicates', () => {
  const base = buildTrade({ accountId: 'A', contract: 'NQZ26', direction: 'Long', contracts: 1, entryTime: '2026-11-10T15:00:00.000Z', exitTime: '2026-11-10T15:05:00.000Z', entryPrice: 21000, exitPrice: 21010, externalId: 'X1' }, DEFAULT_INSTRUMENTS);
  const existing: Trade[] = [base];
  it('by externalId + account', () => {
    expect(isDuplicate({ ...base, entryPrice: 1 }, existing)).toBe(true);
    expect(isDuplicate({ ...base, externalId: 'X2' }, existing)).toBe(false);
    expect(isDuplicate({ ...base, accountId: 'B' }, existing)).toBe(false);
  });
  it('by time + price + qty when no id', () => {
    expect(isDuplicate({ ...base, externalId: null }, [{ ...base, externalId: null }])).toBe(true);
    expect(isDuplicate({ ...base, externalId: null, contracts: 2 }, [{ ...base, externalId: null }])).toBe(false);
  });
});
