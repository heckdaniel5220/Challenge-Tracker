import type { Direction } from '../../db/types';
import { dirSign, round2 } from './pnl';

export interface CopierTradeLike {
  id: string;
  accountId: string;
  rootSymbol: string;
  direction: Direction;
  contracts: number;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  netPnl: number;
  copierClusterId?: string | null;
}

export interface CopierCluster {
  tradeIds: string[];
  accountIds: string[];
  rootSymbol: string;
  direction: Direction;
  entryTime: string;
}

/**
 * Detect copier trades: same root, same direction, entries within ±windowSec on ≥2 different accounts.
 * Each account contributes at most one trade per cluster (closest to the anchor).
 */
export function detectCopierClusters(trades: CopierTradeLike[], windowSec = 3): CopierCluster[] {
  const cand = trades.filter((t) => !t.copierClusterId).sort((a, b) => (a.entryTime < b.entryTime ? -1 : 1));
  const used = new Set<string>();
  const clusters: CopierCluster[] = [];
  for (let i = 0; i < cand.length; i++) {
    const a = cand[i];
    if (used.has(a.id)) continue;
    const ta = Date.parse(a.entryTime);
    const members = new Map<string, CopierTradeLike>([[a.accountId, a]]);
    for (let j = i + 1; j < cand.length; j++) {
      const b = cand[j];
      const tb = Date.parse(b.entryTime);
      if (tb - ta > windowSec * 1000) break;
      if (used.has(b.id) || b.rootSymbol !== a.rootSymbol || b.direction !== a.direction) continue;
      if (members.has(b.accountId)) continue;
      members.set(b.accountId, b);
    }
    if (members.size >= 2) {
      const ts = [...members.values()];
      ts.forEach((t) => used.add(t.id));
      clusters.push({ tradeIds: ts.map((t) => t.id), accountIds: ts.map((t) => t.accountId), rootSymbol: a.rootSymbol, direction: a.direction, entryTime: a.entryTime });
    }
  }
  return clusters;
}

export interface ClusterDeviation {
  accountId: string;
  tradeId: string | null;
  missing: boolean;
  contracts: number;
  entrySlippagePts: number; // vs reference, positive = worse
  exitSlippagePts: number; // positive = worse
  pnlDiff: number; // vs reference per-contract-normalized
  netPnl: number;
}

/**
 * Deviations within a copier cluster relative to a reference trade (leader or first).
 * Slippage in points, positive values mean worse fills than the reference.
 */
export function clusterDeviations(trades: CopierTradeLike[], groupAccountIds: string[], referenceAccountId?: string | null): ClusterDeviation[] {
  if (!trades.length) return [];
  const ref = trades.find((t) => t.accountId === referenceAccountId) ?? trades[0];
  const s = dirSign(ref.direction);
  const refPerContract = ref.netPnl / ref.contracts;
  const out: ClusterDeviation[] = [];
  const accounts = Array.from(new Set([...groupAccountIds, ...trades.map((t) => t.accountId)]));
  for (const acc of accounts) {
    const t = trades.find((x) => x.accountId === acc);
    if (!t) {
      out.push({ accountId: acc, tradeId: null, missing: true, contracts: 0, entrySlippagePts: 0, exitSlippagePts: 0, pnlDiff: 0, netPnl: 0 });
      continue;
    }
    out.push({
      accountId: acc,
      tradeId: t.id,
      missing: false,
      contracts: t.contracts,
      entrySlippagePts: round2((t.entryPrice - ref.entryPrice) * s),
      exitSlippagePts: round2((ref.exitPrice - t.exitPrice) * s),
      pnlDiff: round2(t.netPnl - refPerContract * t.contracts),
      netPnl: t.netPnl
    });
  }
  return out;
}
