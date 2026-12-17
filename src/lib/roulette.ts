import { cryptoRandom } from './caseRandom';

/** European single-zero wheel, clockwise from the top pocket. */
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26] as const;
export const POCKETS = WHEEL.length; // 37
export const POCKET_DEG = 360 / POCKETS;
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type PocketColor = 'red' | 'black' | 'green';
/** Red → SHORT, black → LONG, zero → no trade. */
export type RouletteCall = 'SHORT' | 'LONG' | 'NONE';

export const pocketColor = (n: number): PocketColor => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');
export const pocketCall = (n: number): RouletteCall => ({ red: 'SHORT', black: 'LONG', green: 'NONE' } as const)[pocketColor(n)];

/** Unbiased integer in [0, n) from Web Crypto (rejection sampling). */
export function cryptoInt(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/** Draw the winning pocket (index into WHEEL). */
export const spinPocket = (rng: (n: number) => number = cryptoInt): number => rng(POCKETS);

/** Centre angle of a pocket in wheel coordinates (deg, clockwise from top). */
export const pocketAngle = (index: number) => index * POCKET_DEG;

/** Random landing jitter inside the pocket so the ball doesn't sit dead centre every time. */
export const pocketJitter = (rng: () => number = cryptoRandom) => (rng() - 0.5) * POCKET_DEG * 0.5;
