import type { Direction } from '../../db/types';
import { round2 } from './pnl';

export type Side = 'Buy' | 'Sell';

export interface Fill {
  id?: string;
  account: string;
  contract: string;
  time: string; // UTC ISO
  side: Side;
  qty: number;
  price: number;
  commission?: number;
}

export interface LotMatch {
  qty: number;
  entryPrice: number;
  exitPrice: number;
  entryTime: string;
  exitTime: string;
  direction: Direction;
}

export interface RoundTrip {
  account: string;
  contract: string;
  direction: Direction;
  /** Total contracts opened during the round trip */
  contracts: number;
  maxPosition: number;
  entryTime: string;
  exitTime: string;
  /** volume weighted average entry */
  entryPrice: number;
  /** volume weighted average exit */
  exitPrice: number;
  /** Sum over FIFO matches of (exit − entry) × qty × dir (in points × contracts) */
  pointContracts: number;
  commission: number;
  fillIds: string[];
  matches: LotMatch[];
}

export interface OpenPosition {
  account: string;
  contract: string;
  direction: Direction;
  qty: number;
  avgPrice: number;
}

interface Lot {
  qty: number;
  price: number;
  time: string;
}

interface Building {
  direction: Direction;
  lots: Lot[];
  openedQty: number;
  openedNotional: number;
  closedQty: number;
  closedNotional: number;
  maxPos: number;
  entryTime: string;
  exitTime: string;
  pointContracts: number;
  commission: number;
  fillIds: string[];
  matches: LotMatch[];
}

const EPS = 1e-9;

/**
 * Combine fills into flat-to-flat round trips using FIFO lot matching.
 * Handles partial fills, scale-in / scale-out and reversals (a fill crossing zero is split).
 */
export function matchFillsFifo(fills: Fill[]): { trades: RoundTrip[]; open: OpenPosition[] } {
  const groups = new Map<string, Fill[]>();
  fills.forEach((f, idx) => {
    if (!(f.qty > 0)) return;
    const k = `${f.account}\u0000${f.contract}`;
    const arr = groups.get(k) ?? [];
    arr.push({ ...f, id: f.id ?? String(idx) });
    groups.set(k, arr);
  });
  const trades: RoundTrip[] = [];
  const open: OpenPosition[] = [];

  for (const arr of groups.values()) {
    arr.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    let cur: Building | null = null;
    const finish = (b: Building) => {
      trades.push({
        account: arr[0].account,
        contract: arr[0].contract,
        direction: b.direction,
        contracts: b.openedQty,
        maxPosition: b.maxPos,
        entryTime: b.entryTime,
        exitTime: b.exitTime,
        entryPrice: round6(b.openedNotional / b.openedQty),
        exitPrice: round6(b.closedNotional / b.closedQty),
        pointContracts: round6(b.pointContracts),
        commission: round2(b.commission),
        fillIds: b.fillIds,
        matches: b.matches
      });
    };
    for (const f of arr) {
      let remaining = f.qty;
      const fillDir: Direction = f.side === 'Buy' ? 'Long' : 'Short';
      const commPerUnit = (f.commission ?? 0) / f.qty;
      while (remaining > EPS) {
        if (!cur) {
          cur = {
            direction: fillDir,
            lots: [],
            openedQty: 0,
            openedNotional: 0,
            closedQty: 0,
            closedNotional: 0,
            maxPos: 0,
            entryTime: f.time,
            exitTime: f.time,
            pointContracts: 0,
            commission: 0,
            fillIds: [],
            matches: []
          };
        }
        if (!cur.fillIds.includes(f.id!)) cur.fillIds.push(f.id!);
        if (cur.direction === fillDir) {
          cur.lots.push({ qty: remaining, price: f.price, time: f.time });
          cur.openedQty += remaining;
          cur.openedNotional += remaining * f.price;
          cur.commission += commPerUnit * remaining;
          cur.maxPos = Math.max(cur.maxPos, posQty(cur));
          remaining = 0;
        } else {
          const sign = cur.direction === 'Long' ? 1 : -1;
          while (remaining > EPS && cur.lots.length) {
            const lot = cur.lots[0];
            const q = Math.min(lot.qty, remaining);
            cur.matches.push({ qty: q, entryPrice: lot.price, exitPrice: f.price, entryTime: lot.time, exitTime: f.time, direction: cur.direction });
            cur.pointContracts += (f.price - lot.price) * q * sign;
            cur.closedQty += q;
            cur.closedNotional += q * f.price;
            cur.commission += commPerUnit * q;
            cur.exitTime = f.time;
            lot.qty -= q;
            remaining -= q;
            if (lot.qty <= EPS) cur.lots.shift();
          }
          if (!cur.lots.length) {
            finish(cur);
            cur = null; // remainder (if any) opens a new trade in the fill direction
          }
        }
      }
    }
    if (cur && cur.lots.length) {
      const qty = posQty(cur);
      const notional = cur.lots.reduce((a, l) => a + l.qty * l.price, 0);
      open.push({ account: arr[0].account, contract: arr[0].contract, direction: cur.direction, qty, avgPrice: round6(notional / qty) });
    }
  }
  trades.sort((a, b) => (a.entryTime < b.entryTime ? -1 : 1));
  return { trades, open };
}

function posQty(b: Building): number {
  return b.lots.reduce((a, l) => a + l.qty, 0);
}
function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
