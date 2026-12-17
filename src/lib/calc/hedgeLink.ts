import type { Account, HedgeEntry, Instrument, Trade } from '../../db/types';
import { round2 } from './pnl';

export const NO_HEDGE = '-';
/** Max. entry time difference for automatic matching on a shared hedge account */
export const HEDGE_MATCH_WINDOW_MS = 5 * 60 * 1000;

export interface HedgeResult {
  accountId: string;
  hedgeAccountId: string | null;
  trades: Trade[];
  tradePnl: number;
  manual: number;
  /** Hedge PnL total (trades + manual entries) */
  total: number;
  /** How the hedge trades were found */
  mode: 'matched' | 'manual' | 'none';
}

/**
 * Which trades hedge which challenge.
 *  1. trade.hedgeForAccountId set → explicit.
 *  2. Trades on the challenge's hedge account (account.hedgeAccountId) in opposite direction, same instrument family
 *     (NQ/MNQ …), entry within ±5 min of a challenge trade. If several challenges match, the closest entry wins.
 *  Normal trades on the hedge account (no counterpart) are not counted.
 */
export function assignHedgeTrades(accounts: Account[], trades: Trade[], instruments: Instrument[]): Map<string, Trade[]> {
  const fam = new Map(instruments.map((i) => [i.root, i.family]));
  const family = (t: Trade) => fam.get(t.rootSymbol) ?? t.rootSymbol;
  const out = new Map<string, Trade[]>();
  const push = (accId: string, t: Trade) => {
    const arr = out.get(accId) ?? [];
    arr.push(t);
    out.set(accId, arr);
  };
  const byAcc = new Map<string, Trade[]>();
  for (const t of trades) {
    const arr = byAcc.get(t.accountId) ?? [];
    arr.push(t);
    byAcc.set(t.accountId, arr);
  }
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const users = new Map<string, Account[]>(); // hedge account → challenges using it
  for (const a of accounts) {
    if (!a.hedgeAccountId || a.hedgeAccountId === a.id) continue;
    const arr = users.get(a.hedgeAccountId) ?? [];
    arr.push(a);
    users.set(a.hedgeAccountId, arr);
  }
  for (const t of trades) {
    const explicit = t.hedgeForAccountId;
    if (explicit === NO_HEDGE) continue;
    if (explicit) {
      if (accById.has(explicit) && explicit !== t.accountId) push(explicit, t);
      continue;
    }
    const cands = users.get(t.accountId);
    if (!cands?.length) continue;
    const te = Date.parse(t.entryTime);
    let best: { id: string; dt: number } | null = null;
    for (const c of cands) {
      for (const o of byAcc.get(c.id) ?? []) {
        if (o.direction === t.direction || family(o) !== family(t)) continue;
        const dt = Math.abs(Date.parse(o.entryTime) - te);
        if (dt <= HEDGE_MATCH_WINDOW_MS && (!best || dt < best.dt)) best = { id: c.id, dt };
      }
    }
    if (best) push(best.id, t);
  }
  return out;
}

export function hedgeResults(accounts: Account[], trades: Trade[], entries: HedgeEntry[], instruments: Instrument[]): Map<string, HedgeResult> {
  const assigned = assignHedgeTrades(accounts, trades, instruments);
  const res = new Map<string, HedgeResult>();
  for (const a of accounts) {
    const ts = assigned.get(a.id) ?? [];
    const manual = entries.filter((e) => e.accountId === a.id).reduce((s, e) => s + e.amount, 0);
    const tradePnl = ts.reduce((s, t) => s + t.netPnl, 0);
    const mode: HedgeResult['mode'] = a.hedgeAccountId || ts.length ? 'matched' : manual ? 'manual' : 'none';
    res.set(a.id, { accountId: a.id, hedgeAccountId: a.hedgeAccountId ?? null, trades: ts, tradePnl: round2(tradePnl), manual: round2(manual), total: round2(tradePnl + manual), mode });
  }
  return res;
}

/** Trades that are hedge trades for some challenge (id → challenge id). */
export function hedgeTradeIndex(results: Map<string, HedgeResult>): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of results.values()) for (const t of r.trades) m.set(t.id, r.accountId);
  return m;
}
