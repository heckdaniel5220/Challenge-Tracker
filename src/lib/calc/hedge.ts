import type { Direction, Instrument } from '../../db/types';
import { dirSign, round2 } from './pnl';

export interface HedgeTradeLike {
  id: string;
  accountId: string;
  rootSymbol: string;
  direction: Direction;
  contracts: number;
  entryTime: string;
  netPnl: number;
  commission: number;
  fees: number;
  hedgeGroupId?: string | null;
}

/** Smallest point value within the family (micro unit). */
export function microPointValue(family: string, instruments: Instrument[]): number {
  const pvs = instruments.filter((i) => i.family === family).map((i) => i.pointValue);
  return pvs.length ? Math.min(...pvs) : 1;
}

/** Normalized exposure in micro-equivalents. 1 NQ (pv 20) = 10 MNQ (pv 2). */
export function normalizedContracts(contracts: number, inst: Instrument, instruments: Instrument[]): number {
  return (contracts * inst.pointValue) / microPointValue(inst.family, instruments);
}

/** Signed $ per point exposure. */
export function dollarPerPoint(contracts: number, inst: Pick<Instrument, 'pointValue'>, direction: Direction): number {
  return contracts * inst.pointValue * dirSign(direction);
}

export interface HedgeSuggestion {
  tradeIds: string[];
  family: string;
  /** seconds between entries */
  gapSeconds: number;
}

/**
 * Suggest hedge pairs: same family (NQ↔MNQ etc.), opposite direction, different accounts,
 * entries within ±windowSec. Trades already in a hedge group are ignored. Greedy closest match.
 */
export function suggestHedges(trades: HedgeTradeLike[], instruments: Instrument[], windowSec = 120): HedgeSuggestion[] {
  const fam = new Map(instruments.map((i) => [i.root, i.family]));
  const cand = trades.filter((t) => !t.hedgeGroupId && fam.has(t.rootSymbol));
  const used = new Set<string>();
  const pairs: { a: HedgeTradeLike; b: HedgeTradeLike; gap: number }[] = [];
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      const a = cand[i],
        b = cand[j];
      if (a.accountId === b.accountId || a.direction === b.direction) continue;
      if (fam.get(a.rootSymbol) !== fam.get(b.rootSymbol)) continue;
      const gap = Math.abs(Date.parse(a.entryTime) - Date.parse(b.entryTime)) / 1000;
      if (gap <= windowSec) pairs.push({ a, b, gap });
    }
  }
  pairs.sort((x, y) => x.gap - y.gap);
  const out: HedgeSuggestion[] = [];
  for (const p of pairs) {
    if (used.has(p.a.id) || used.has(p.b.id)) continue;
    used.add(p.a.id);
    used.add(p.b.id);
    out.push({ tradeIds: [p.a.id, p.b.id], family: fam.get(p.a.rootSymbol)!, gapSeconds: p.gap });
  }
  return out;
}

export interface HedgeSideSummary {
  accountId: string;
  direction: Direction | 'Mixed';
  netPnl: number;
  /** $ per point (signed) */
  dollarPerPoint: number;
  microEquivalent: number;
  fees: number;
}

export interface HedgeSummary {
  netPnl: number;
  grossLong: number;
  grossShort: number;
  sides: HedgeSideSummary[];
  /** net $ per point exposure (0 = perfectly hedged) */
  netDollarPerPoint: number;
  longMicro: number;
  shortMicro: number;
  tradingFees: number;
  allocatedAccountCosts: number;
  result: number;
}

/**
 * Summarize a hedge group. `accountCostShare` = per account the share of account costs (eval fees etc.)
 * allocated to this group.
 */
export function summarizeHedge(trades: HedgeTradeLike[], instruments: Instrument[], accountCostShare: Record<string, number> = {}): HedgeSummary {
  const map = new Map(instruments.map((i) => [i.root, i]));
  const byAcc = new Map<string, HedgeSideSummary>();
  let longMicro = 0,
    shortMicro = 0,
    netDpp = 0,
    fees = 0,
    grossLong = 0,
    grossShort = 0;
  for (const t of trades) {
    const inst = map.get(t.rootSymbol);
    if (!inst) continue;
    const micro = normalizedContracts(t.contracts, inst, instruments);
    const dpp = dollarPerPoint(t.contracts, inst, t.direction);
    if (t.direction === 'Long') {
      longMicro += micro;
      grossLong += t.netPnl;
    } else {
      shortMicro += micro;
      grossShort += t.netPnl;
    }
    netDpp += dpp;
    fees += t.commission + t.fees;
    const s = byAcc.get(t.accountId) ?? { accountId: t.accountId, direction: t.direction, netPnl: 0, dollarPerPoint: 0, microEquivalent: 0, fees: 0 };
    if (s.direction !== t.direction) s.direction = 'Mixed';
    s.netPnl = round2(s.netPnl + t.netPnl);
    s.dollarPerPoint += dpp;
    s.microEquivalent += micro;
    s.fees = round2(s.fees + t.commission + t.fees);
    byAcc.set(t.accountId, s);
  }
  const net = round2(trades.reduce((a, t) => a + t.netPnl, 0));
  const allocated = round2(Object.entries(accountCostShare).filter(([id]) => byAcc.has(id)).reduce((a, [, v]) => a + v, 0));
  return {
    netPnl: net,
    grossLong: round2(grossLong),
    grossShort: round2(grossShort),
    sides: [...byAcc.values()],
    netDollarPerPoint: round2(netDpp),
    longMicro,
    shortMicro,
    tradingFees: round2(fees),
    allocatedAccountCosts: allocated,
    result: round2(net - allocated)
  };
}

/** Expected value per closed hedge group (mean result). */
export function hedgeExpectedValue(results: number[]): { count: number; ev: number; total: number } {
  if (!results.length) return { count: 0, ev: 0, total: 0 };
  const total = round2(results.reduce((a, b) => a + b, 0));
  return { count: results.length, ev: round2(total / results.length), total };
}
