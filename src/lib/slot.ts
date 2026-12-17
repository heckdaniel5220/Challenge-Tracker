import { cryptoRandom, type Side } from './caseRandom';
import { cryptoInt } from './roulette';

/** Reel symbols. Only LONG / SHORT triples pay out (= an entry); everything else is "no entry". */
export const SYMBOLS = ['LONG', 'SHORT', 'candle', 'dollar', 'rocket', 'flame', 'gem'] as const;
export type Sym = (typeof SYMBOLS)[number];
export const FILLERS: Sym[] = ['candle', 'dollar', 'rocket', 'flame', 'gem'];

/** Hit odds "1 in N" a user can pick. */
export const ODDS = [4, 6, 8, 12, 20] as const;
export const DEFAULT_ODDS = 8;

export interface SlotOutcome {
  hit: boolean;
  side: Side | null;
  reels: [Sym, Sym, Sym];
  /** first two reels show the same entry symbol but the third misses */
  nearMiss: boolean;
}

const pick = <T,>(arr: readonly T[], rng: () => number) => arr[Math.floor(rng() * arr.length)];

/**
 * Decide the spin up front. P(entry) = 1/odds via Web Crypto, then LONG/SHORT 50/50.
 * A miss never shows three identical symbols.
 */
export function spinSlot(odds: number, rngInt: (n: number) => number = cryptoInt, rng: () => number = cryptoRandom): SlotOutcome {
  if (rngInt(odds) === 0) {
    const side: Side = rngInt(2) === 0 ? 'LONG' : 'SHORT';
    return { hit: true, side, reels: [side, side, side], nearMiss: false };
  }
  if (rng() < 0.3) {
    const s: Sym = rng() < 0.5 ? 'LONG' : 'SHORT';
    const third = pick(SYMBOLS.filter((x) => x !== s), rng);
    return { hit: false, side: null, reels: [s, s, third], nearMiss: true };
  }
  for (;;) {
    const reels = [pick(SYMBOLS, rng), pick(SYMBOLS, rng), pick(SYMBOLS, rng)] as [Sym, Sym, Sym];
    if (!(reels[0] === reels[1] && reels[1] === reels[2])) return { hit: false, side: null, reels, nearMiss: reels[0] === reels[1] && (reels[0] === 'LONG' || reels[0] === 'SHORT') };
  }
}

/** Reel strip: previous 3 visible symbols on top, random middle, target at index len-2. */
export function buildStrip(prev: [Sym, Sym, Sym], target: Sym, length: number, rng: () => number = cryptoRandom): Sym[] {
  const strip: Sym[] = [...prev];
  while (strip.length < length - 2) strip.push(pick(SYMBOLS, rng));
  strip.push(target, pick(SYMBOLS, rng));
  return strip;
}
