import type { Bar } from '../trend';

/** Deterministic-free random walk with drifting regimes – demo only. */
export class MarketSim {
  private drift = 0;
  private regimeLeft = 0;
  price: number;
  constructor(start = 21500) {
    this.price = start;
  }
  private gauss(): number {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  /** Advance one step (dt minutes of 1m volatility ~ 6 pts). */
  step(dtMin = 1): number {
    if (this.regimeLeft <= 0) {
      const r = Math.random();
      this.drift = r < 0.35 ? 0.9 : r < 0.7 ? -0.9 : 0;
      this.regimeLeft = 60 + Math.random() * 240;
    }
    this.regimeLeft -= dtMin;
    this.price += this.drift * dtMin + this.gauss() * 6 * Math.sqrt(dtMin);
    this.price = Math.round(this.price * 4) / 4;
    return this.price;
  }
  history(n: number, now = Date.now()): Bar[] {
    const out: Bar[] = [];
    const t0 = Math.floor(now / 60000) * 60000 - n * 60000;
    for (let i = 0; i < n; i++) {
      const o = this.price;
      let h = o, l = o;
      for (let k = 0; k < 4; k++) {
        const p = this.step(0.25);
        h = Math.max(h, p);
        l = Math.min(l, p);
      }
      out.push({ t: t0 + i * 60000, o, h, l, c: this.price, v: 200 + Math.round(Math.random() * 800) });
    }
    return out;
  }
}
