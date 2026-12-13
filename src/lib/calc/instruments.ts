import type { Instrument } from '../../db/types';

export const DEFAULT_INSTRUMENTS: Instrument[] = [
  { root: 'NQ', name: 'E-mini Nasdaq-100', exchange: 'CME', tickSize: 0.25, tickValue: 5, pointValue: 20, category: 'Index', family: 'NQ' },
  { root: 'MNQ', name: 'Micro E-mini Nasdaq-100', exchange: 'CME', tickSize: 0.25, tickValue: 0.5, pointValue: 2, category: 'Index', family: 'NQ' },
  { root: 'ES', name: 'E-mini S&P 500', exchange: 'CME', tickSize: 0.25, tickValue: 12.5, pointValue: 50, category: 'Index', family: 'ES' },
  { root: 'MES', name: 'Micro E-mini S&P 500', exchange: 'CME', tickSize: 0.25, tickValue: 1.25, pointValue: 5, category: 'Index', family: 'ES' },
  { root: 'YM', name: 'E-mini Dow ($5)', exchange: 'CBOT', tickSize: 1, tickValue: 5, pointValue: 5, category: 'Index', family: 'YM' },
  { root: 'MYM', name: 'Micro E-mini Dow', exchange: 'CBOT', tickSize: 1, tickValue: 0.5, pointValue: 0.5, category: 'Index', family: 'YM' },
  { root: 'RTY', name: 'E-mini Russell 2000', exchange: 'CME', tickSize: 0.1, tickValue: 5, pointValue: 50, category: 'Index', family: 'RTY' },
  { root: 'M2K', name: 'Micro E-mini Russell 2000', exchange: 'CME', tickSize: 0.1, tickValue: 0.5, pointValue: 5, category: 'Index', family: 'RTY' },
  { root: 'CL', name: 'Crude Oil', exchange: 'NYMEX', tickSize: 0.01, tickValue: 10, pointValue: 1000, category: 'Energie', family: 'CL' },
  { root: 'MCL', name: 'Micro Crude Oil', exchange: 'NYMEX', tickSize: 0.01, tickValue: 1, pointValue: 100, category: 'Energie', family: 'CL' },
  { root: 'GC', name: 'Gold', exchange: 'COMEX', tickSize: 0.1, tickValue: 10, pointValue: 100, category: 'Metall', family: 'GC' },
  { root: 'MGC', name: 'Micro Gold', exchange: 'COMEX', tickSize: 0.1, tickValue: 1, pointValue: 10, category: 'Metall', family: 'GC' }
];

export const MONTH_CODES = ['F', 'G', 'H', 'J', 'K', 'M', 'N', 'Q', 'U', 'V', 'X', 'Z'] as const;

export interface ParsedContract {
  root: string;
  /** 1..12 or null if no month could be parsed */
  month: number | null;
  /** full year, e.g. 2027 */
  year: number | null;
}

function fullYear(y: string, refYear: number): number {
  if (y.length === 4) return Number(y);
  if (y.length === 2) return 2000 + Number(y);
  // single digit: choose the closest decade >= refYear - 1
  const d = Number(y);
  const base = Math.floor(refYear / 10) * 10;
  let year = base + d;
  if (year < refYear - 1) year += 10;
  return year;
}

/**
 * Map a contract symbol to its root. Supports:
 *  NQH27, MNQZ26, NQH7, /NQH27, NQ 03-27 (NinjaTrader), CON.F.US.MNQ.Z26 (ProjectX), F.US.ENQH25 (CQG-ish), NQH27.CME
 * `knownRoots` is used to resolve ambiguous roots (longest match wins).
 */
export function parseContract(symbol: string, knownRoots: string[] = DEFAULT_INSTRUMENTS.map((i) => i.root), refYear = new Date().getUTCFullYear()): ParsedContract {
  let s = symbol.trim().toUpperCase();
  if (!s) return { root: '', month: null, year: null };
  s = s.replace(/^\//, '');

  // ProjectX: CON.F.US.MNQ.Z26
  const px = s.match(/^CON\.F\.[A-Z]+\.([A-Z0-9]+)\.([FGHJKMNQUVXZ])(\d{1,2})$/);
  if (px) return { root: px[1], month: MONTH_CODES.indexOf(px[2] as never) + 1, year: fullYear(px[3], refYear) };

  // NinjaTrader: "NQ 03-27" or "MNQ 12-26"
  const nt = s.match(/^([A-Z0-9]+)\s+(\d{2})-(\d{2})$/);
  if (nt) return { root: nt[1], month: Number(nt[2]), year: fullYear(nt[3], refYear) };

  // strip exchange suffix and spaces
  s = s.replace(/\.(CME|CBOT|NYMEX|COMEX|GLOBEX)$/, '').replace(/\s+/g, '');
  if (s.startsWith('F.US.')) s = s.slice(5);

  const m = s.match(/^([A-Z0-9]+?)([FGHJKMNQUVXZ])(\d{1,4})$/);
  if (m) {
    let root = m[1];
    // resolve CQG style prefixes like ENQ -> NQ, MNQ stays MNQ
    if (!knownRoots.includes(root)) {
      const match = knownRoots.filter((r) => root.endsWith(r)).sort((a, b) => b.length - a.length)[0];
      if (match) root = match;
    }
    return { root, month: MONTH_CODES.indexOf(m[2] as never) + 1, year: fullYear(m[3], refYear) };
  }
  return { root: s, month: null, year: null };
}

export function rootOf(symbol: string, knownRoots?: string[]): string {
  return parseContract(symbol, knownRoots).root;
}

export function instrumentMap(list: Instrument[]): Map<string, Instrument> {
  return new Map(list.map((i) => [i.root, i]));
}
