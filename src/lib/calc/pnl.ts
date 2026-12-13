import type { Direction, Instrument } from '../../db/types';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function dirSign(d: Direction): 1 | -1 {
  return d === 'Long' ? 1 : -1;
}

/** Points gained per contract (positive = profit). */
export function pointsPerContract(entry: number, exit: number, direction: Direction): number {
  return (exit - entry) * dirSign(direction);
}

/** grossPnl = (exit − entry) × pointValue × contracts × direction */
export function grossPnl(entry: number, exit: number, pointValue: number, contracts: number, direction: Direction): number {
  return round2((exit - entry) * pointValue * contracts * dirSign(direction));
}

export function ticksFromPoints(points: number, tickSize: number): number {
  return Math.round((points / tickSize) * 1000) / 1000;
}

/** Round-turn commission: per contract per side × 2 sides × contracts. */
export function roundTurnCommission(perSide: number, contracts: number): number {
  return round2(perSide * 2 * contracts);
}

export const PNL_TOLERANCE = 1;

export interface TradeCalcInput {
  direction: Direction;
  contracts: number;
  entryPrice: number;
  exitPrice: number;
  importedGross?: number | null;
  commission?: number | null;
  fees?: number | null;
}

export interface TradeCalcResult {
  points: number;
  ticks: number;
  calcGrossPnl: number;
  grossPnl: number;
  commission: number;
  fees: number;
  netPnl: number;
  flagged: boolean;
}

/** Compute derived trade values. Imported gross has priority; deviations > $1 flag the trade. */
export function calcTrade(t: TradeCalcInput, inst: Pick<Instrument, 'pointValue' | 'tickSize'>): TradeCalcResult {
  const points = round2(pointsPerContract(t.entryPrice, t.exitPrice, t.direction) * 10000) / 10000;
  const calc = grossPnl(t.entryPrice, t.exitPrice, inst.pointValue, t.contracts, t.direction);
  const hasImported = t.importedGross !== null && t.importedGross !== undefined && Number.isFinite(t.importedGross);
  const gross = hasImported ? round2(t.importedGross as number) : calc;
  const flagged = hasImported && Math.abs(gross - calc) > PNL_TOLERANCE;
  const commission = round2(t.commission ?? 0);
  const fees = round2(t.fees ?? 0);
  return {
    points,
    ticks: ticksFromPoints(points, inst.tickSize),
    calcGrossPnl: calc,
    grossPnl: gross,
    commission,
    fees,
    netPnl: round2(gross - commission - fees),
    flagged
  };
}

/** Convert a $ distance into points / ticks of a given instrument for a given contract count. */
export function dollarsToPoints(dollars: number, inst: Pick<Instrument, 'pointValue'>, contracts = 1): number {
  return dollars / (inst.pointValue * contracts);
}
export function dollarsToTicks(dollars: number, inst: Pick<Instrument, 'tickValue'>, contracts = 1): number {
  return dollars / (inst.tickValue * contracts);
}
