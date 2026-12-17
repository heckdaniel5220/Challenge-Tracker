export type Side = 'LONG' | 'SHORT';
export type Tier = 'common' | 'rare' | 'epic' | 'legendary';

/** Uniform random float in [0, 1) from the Web Crypto CSPRNG. */
export function cryptoRandom(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}

/** 50/50 Long or Short. The decision is made here – the animation only shows it. */
export function pickSide(rng: () => number = cryptoRandom): Side {
  return rng() < 0.5 ? 'LONG' : 'SHORT';
}

/** Cosmetic rarity only (does not influence the side): 70 / 20 / 8 / 2 %. */
export function pickTier(rng: () => number = cryptoRandom): Tier {
  const x = rng();
  return x < 0.02 ? 'legendary' : x < 0.1 ? 'epic' : x < 0.3 ? 'rare' : 'common';
}

export interface ReelItem {
  side: Side;
  tier: Tier;
}

export const REEL_LENGTH = 64;
export const WIN_INDEX = 56;

/** Reel with random fillers and the already drawn result at WIN_INDEX. */
export function buildReel(result: ReelItem, rng: () => number = cryptoRandom): ReelItem[] {
  const items: ReelItem[] = [];
  for (let i = 0; i < REEL_LENGTH; i++) items.push(i === WIN_INDEX ? result : { side: pickSide(rng), tier: pickTier(rng) });
  // a near miss right next to the winner makes it more dramatic
  if (rng() < 0.6) items[WIN_INDEX + 1] = { side: result.side === 'LONG' ? 'SHORT' : 'LONG', tier: pickTier(rng) };
  return items;
}

/** Random landing point inside the winning item (fraction of the item width, never on the edge). */
export function landingOffset(rng: () => number = cryptoRandom): number {
  return 0.12 + rng() * 0.76;
}

/** Ease-out with a slow, tense ending. */
export const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5);
