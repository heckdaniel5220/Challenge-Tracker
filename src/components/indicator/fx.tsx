import { useMemo, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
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
    thunk: () => {
      tone(140, 0.12, 'square', 0.07, 0, 60);
      tone(2200, 0.03, 'triangle', 0.04);
    },
    lever: () => {
      tone(320, 0.18, 'sawtooth', 0.05, 0, 90);
      tone(90, 0.25, 'sine', 0.12, 0.12, 50);
    },
    coins: () => {
      for (let i = 0; i < 14; i++) tone(1800 + Math.random() * 1400, 0.06, 'triangle', 0.05, i * 0.06);
    },
    anticipation: () => tone(220, 1.4, 'sawtooth', 0.03, 0, 660),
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


/** Fullscreen result: flash, rays, particles, big text. */
export function RevealOverlay({ color, icon, title, kicker, line, seed, small, onAgain, onClose }: { color: string; icon: ReactNode; title: string; kicker: ReactNode; line: string; seed: number; small?: boolean; onAgain: () => void; onClose: () => void }) {
  return (
    <div className="anim-screen-shake fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-black/95 backdrop-blur-sm">
      <button className="absolute right-5 top-5 rounded p-2 text-muted hover:text-fg" onClick={onClose} aria-label="Schließen">
        <X size={22} />
      </button>
      <div className="anim-flash pointer-events-none absolute inset-0" style={{ background: color }} />
      <div className="anim-rays pointer-events-none absolute left-1/2 top-1/2 h-[1400px] w-[1400px] opacity-25" style={{ background: `repeating-conic-gradient(${color}55 0deg 8deg, transparent 8deg 22deg)`, maskImage: 'radial-gradient(circle, black 0%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 60%)' }} />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${color}55 0%, transparent 65%)` }} />
      <Particles color={color} seed={seed} />
      <div className="anim-reveal-pop relative flex flex-col items-center text-center">
        <div className="flex items-center gap-3 font-mono text-[13px] uppercase tracking-[0.4em] text-muted">{kicker}</div>
        <div className="mt-4" style={{ color, filter: `drop-shadow(0 0 30px ${color})` }}>{icon}</div>
        <div className="mt-2 font-mono font-bold leading-none tracking-[0.06em]" style={{ fontSize: small ? 'clamp(56px, 10vw, 130px)' : 'clamp(84px, 16vw, 190px)', color: '#fff', textShadow: `0 0 30px ${color}, 0 0 80px ${color}, 0 6px 0 ${color}` }}>
          {title}
        </div>
        <div className="mt-5 text-[15px] text-muted">{line}</div>
        <div className="mt-8 flex gap-3">
          <button className="btn btn-primary px-6 py-2.5 font-mono uppercase tracking-[0.2em]" onClick={onAgain}>Nochmal</button>
          <button className="btn px-6 py-2.5" onClick={onClose}>Schließen</button>
        </div>
      </div>
    </div>
  );
}
