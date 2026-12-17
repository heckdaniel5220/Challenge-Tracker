import { useMemo, useRef } from 'react';
import { cryptoRandom } from '../../lib/caseRandom';

export const FX = { long: '#34d378', short: '#ff4d4f', none: '#19c37d' };

// ---------- sound (Web Audio, no files) ----------
export function useSound(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const ctx = () => {
    if (!enabled) return null;
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    if (ctxRef.current.state === 'suspended') void ctxRef.current.resume();
    return ctxRef.current;
  };
  const tone = (freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) => {
    const c = ctx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  };
  return {
    tick: (speed: number) => tone(1400 + speed * 900, 0.035, 'square', 0.035),
    rumble: () => {
      for (let i = 0; i < 9; i++) tone(70 + i * 6, 0.12, 'sawtooth', 0.05, i * 0.11);
    },
    open: () => tone(180, 0.5, 'sawtooth', 0.08, 0, 1200),
    click: (vol = 0.05) => tone(2600 + Math.random() * 900, 0.02, 'triangle', vol),
    whoosh: () => tone(900, 1.2, 'sawtooth', 0.025, 0, 120),
    sad: () => [392, 330, 262].forEach((f, i) => tone(f, 0.45, 'triangle', 0.08, i * 0.16)),
    win: (legend: boolean) => {
      const notes = legend ? [523, 659, 784, 1047, 1319] : [440, 554, 659, 880];
      notes.forEach((f, i) => tone(f, 0.5, 'triangle', 0.09, i * 0.09));
      tone(60, 0.6, 'sine', 0.2, 0, 40);
    }
  };
}


export function Particles({ color, seed }: { color: string; seed: number }) {
  const parts = useMemo(
    () =>
      Array.from({ length: 70 }, () => {
        const a = cryptoRandom() * Math.PI * 2;
        const dist = 180 + cryptoRandom() * 520;
        return { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, rot: (cryptoRandom() - 0.5) * 900, dur: 0.9 + cryptoRandom() * 1.4, size: 4 + cryptoRandom() * 9, white: cryptoRandom() < 0.3, round: cryptoRandom() < 0.5 };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed]
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2">
      {parts.map((p, i) => (
        <span
          key={i}
          className="anim-particle absolute left-0 top-0"
          style={{ width: p.size, height: p.size, background: p.white ? '#fff' : color, borderRadius: p.round ? 999 : 1, boxShadow: `0 0 10px ${color}`, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px`, ['--rot' as string]: `${p.rot}deg`, ['--dur' as string]: `${p.dur}s` }}
        />
      ))}
    </div>
  );
}

