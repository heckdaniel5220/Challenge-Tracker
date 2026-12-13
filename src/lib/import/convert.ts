import type { Direction, Trade } from '../../db/types';
import type { TradeInput } from '../../db/repo';
import { parseDateTime, parseNumber } from '../calc/parse';
import { matchFillsFifo, type Fill } from '../calc/fifo';
import type { ImportPreset, Mapping } from './presets';

export type Row = Record<string, string>;

export interface ConvertOptions {
  preset: ImportPreset;
  mapping: Mapping;
  timezone: string;
  dateOrder: 'MDY' | 'DMY';
  /** Fallback account (internal id) if no account column is mapped */
  defaultAccountId: string | null;
  /** Maps raw account values from the CSV → internal account id */
  accountMap: Record<string, string>;
}

export interface ConvertedRow {
  input: Omit<TradeInput, 'accountId'> & { accountId: string | null };
  rawAccount: string;
  error?: string;
}

export interface ConvertResult {
  rows: ConvertedRow[];
  errors: string[];
  openPositions: string[];
}

const get = (row: Row, mapping: Mapping, field: string): string => {
  const col = mapping[field];
  return col ? (row[col] ?? '').trim() : '';
};

export function parseDirection(v: string): Direction | null {
  const s = v.trim().toLowerCase();
  if (['long', 'buy', 'b', 'bot', 'bought', 'l'].includes(s)) return 'Long';
  if (['short', 'sell', 's', 'sld', 'sold'].includes(s)) return 'Short';
  return null;
}

export function convertRows(rows: Row[], o: ConvertOptions): ConvertResult {
  return o.preset.mode === 'fills' ? convertFills(rows, o) : convertTrades(rows, o);
}

function resolveAccount(raw: string, o: ConvertOptions): string | null {
  if (raw && o.accountMap[raw]) return o.accountMap[raw];
  return o.defaultAccountId;
}

function convertTrades(rows: Row[], o: ConvertOptions): ConvertResult {
  const out: ConvertedRow[] = [];
  const errors: string[] = [];
  rows.forEach((row, idx) => {
    const m = o.mapping;
    const rawAccount = get(row, m, 'account');
    const contract = get(row, m, 'contract');
    const qty = Math.abs(parseNumber(get(row, m, 'contracts')) ?? 0);
    if (!contract || !qty) {
      if (Object.values(row).some((v) => v && v.trim())) errors.push(`Zeile ${idx + 2}: Kontrakt/Menge fehlt`);
      return;
    }
    let direction = parseDirection(get(row, m, 'direction'));
    let entryPrice = parseNumber(get(row, m, 'entryPrice'));
    let exitPrice = parseNumber(get(row, m, 'exitPrice'));
    let entryTime = parseDateTime(get(row, m, 'entryTime'), o.timezone, o.dateOrder);
    let exitTime = parseDateTime(get(row, m, 'exitTime'), o.timezone, o.dateOrder);
    // Buy/Sell layout (Tradovate performance): direction derived from which leg came first
    if (m.buyPrice && m.sellPrice) {
      const bp = parseNumber(get(row, m, 'buyPrice'));
      const sp = parseNumber(get(row, m, 'sellPrice'));
      const bt = parseDateTime(get(row, m, 'buyTime'), o.timezone, o.dateOrder);
      const st = parseDateTime(get(row, m, 'sellTime'), o.timezone, o.dateOrder);
      if (bp !== null && sp !== null && bt && st) {
        direction = direction ?? (bt <= st ? 'Long' : 'Short');
        if (direction === 'Long') {
          entryPrice = bp;
          exitPrice = sp;
          entryTime = bt;
          exitTime = st;
        } else {
          entryPrice = sp;
          exitPrice = bp;
          entryTime = st;
          exitTime = bt;
        }
      }
    }
    if (!direction || entryPrice === null || exitPrice === null || !entryTime) {
      errors.push(`Zeile ${idx + 2}: Richtung/Preise/Zeit nicht lesbar`);
      return;
    }
    const commission = m.commission ? Math.abs(parseNumber(get(row, m, 'commission')) ?? 0) : null;
    const fees = m.fees ? Math.abs(parseNumber(get(row, m, 'fees')) ?? 0) : null;
    let gross = m.grossPnl ? parseNumber(get(row, m, 'grossPnl')) : null;
    if (gross !== null && o.preset.pnlIsNet) gross = gross + (commission ?? 0) + (fees ?? 0);
    const mae = m.mae ? Math.abs(parseNumber(get(row, m, 'mae')) ?? 0) || null : null;
    const mfe = m.mfe ? Math.abs(parseNumber(get(row, m, 'mfe')) ?? 0) || null : null;
    out.push({
      rawAccount,
      input: {
        accountId: resolveAccount(rawAccount, o),
        externalId: get(row, m, 'externalId') || null,
        contract,
        direction,
        contracts: qty,
        entryTime,
        exitTime: exitTime ?? entryTime,
        entryPrice,
        exitPrice,
        importedGross: gross,
        commission,
        fees,
        mae,
        mfe,
        source: o.preset.id
      }
    });
  });
  return { rows: out, errors, openPositions: [] };
}

function convertFills(rows: Row[], o: ConvertOptions): ConvertResult {
  const errors: string[] = [];
  const fills: (Fill & { rawAccount: string })[] = [];
  const m = o.mapping;
  rows.forEach((row, idx) => {
    if (m.status && o.preset.statusFilter?.length) {
      const st = get(row, m, 'status').toLowerCase();
      if (!o.preset.statusFilter.includes(st)) return;
    }
    const contract = get(row, m, 'contract');
    const side = parseDirection(get(row, m, 'side'));
    const qty = Math.abs(parseNumber(get(row, m, 'qty')) ?? 0);
    const price = parseNumber(get(row, m, 'price'));
    let timeStr = get(row, m, 'time');
    const date = get(row, m, 'date');
    if (date && !/\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/.test(timeStr)) timeStr = `${date} ${timeStr}`;
    const time = parseDateTime(timeStr, o.timezone, o.dateOrder);
    if (!contract || !side || !qty || price === null || !time) {
      if (Object.values(row).some((v) => v && v.trim())) errors.push(`Zeile ${idx + 2}: Fill unvollständig`);
      return;
    }
    const rawAccount = get(row, m, 'account');
    const commission = m.commission ? Math.abs(parseNumber(get(row, m, 'commission')) ?? 0) : undefined;
    fills.push({
      id: get(row, m, 'fillId') || `row${idx}`,
      account: rawAccount || '__default__',
      rawAccount,
      contract: contract.toUpperCase(),
      time,
      side: side === 'Long' ? 'Buy' : 'Sell',
      qty,
      price,
      commission
    });
  });
  const hasComm = !!m.commission;
  const { trades, open } = matchFillsFifo(fills);
  const out: ConvertedRow[] = trades.map((t) => {
    const rawAccount = t.account === '__default__' ? '' : t.account;
    return {
      rawAccount,
      input: {
        accountId: resolveAccount(rawAccount, o),
        externalId: t.fillIds.join('+'),
        contract: t.contract,
        direction: t.direction,
        contracts: t.contracts,
        entryTime: t.entryTime,
        exitTime: t.exitTime,
        entryPrice: t.entryPrice,
        exitPrice: t.exitPrice,
        importedGross: null,
        commission: hasComm ? t.commission : null,
        fees: null,
        source: o.preset.id,
        // exact FIFO points for VWAP rounding consistency
        notes: t.matches.length > 1 ? `FIFO aus ${t.fillIds.length} Fills` : ''
      }
    };
  });
  return {
    rows: out,
    errors,
    openPositions: open.map((p) => `${p.account === '__default__' ? '' : p.account + ' '}${p.contract}: ${p.direction} ${p.qty} @ ${p.avgPrice} (offen, nicht importiert)`)
  };
}

/** Duplicate detection: externalId + accountId, else entryTime + entryPrice + contracts (+ account). */
export function isDuplicate(t: Pick<Trade, 'accountId' | 'externalId' | 'entryTime' | 'entryPrice' | 'contracts'>, existing: Trade[]): boolean {
  return existing.some((e) => {
    if (e.accountId !== t.accountId) return false;
    if (t.externalId && e.externalId) return e.externalId === t.externalId;
    return Math.abs(Date.parse(e.entryTime) - Date.parse(t.entryTime)) < 1000 && e.entryPrice === t.entryPrice && e.contracts === t.contracts;
  });
}
