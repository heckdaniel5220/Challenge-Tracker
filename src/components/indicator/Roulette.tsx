import { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, TrendingDown, TrendingUp, X } from 'lucide-react';
import { FX, Particles, useSound } from './fx';
import { POCKET_DEG, POCKETS, WHEEL, pocketAngle, pocketCall, pocketColor, pocketJitter, spinPocket, type PocketColor, type RouletteCall } from '../../lib/roulette';

const SPIN_MS = 7400;
const HISTORY_KEY = 'pl-roulette-history';

const POCKET_FILL: Record<PocketColor, string> = { red: '#c4161c', black: '#101010', green: '#0f8a4f' };
const CALL: Record<RouletteCall, { label: string; color: string; line: string; colorName: string }> = {
  LONG: { label: 'LONG', color: FX.long, line: 'Schwarz sagt: kaufen.', colorName: 'Schwarz' },
  SHORT: { label: 'SHORT', color: FX.short, line: 'Rot sagt: verkaufen.', colorName: 'Rot' },
  NONE: { label: 'KEIN TRADE', color: FX.none, line: 'Die Null sagt: Finger weg, heute kein Trade.', colorName: 'Null' }
};

interface Spin {
  n: number;
  at: string;
}
const loadHistory = (): Spin[] => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
};

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const pt = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)] as const;
};
function sector(a0: number, a1: number, r0: number, r1: number) {
  const [x0, y0] = pt(a0, r1);
  const [x1, y1] = pt(a1, r1);
  const [x2, y2] = pt(a1, r0);
  const [x3, y3] = pt(a0, r0);
  return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}

const R_TRACK = 222;
const R_POCKET = 178;
const BULBS = 28;

function CallIcon({ call, size }: { call: RouletteCall; size: number }) {
  if (call === 'LONG') return <TrendingUp size={size} strokeWidth={2.4} />;
  if (call === 'SHORT') return <TrendingDown size={size} strokeWidth={2.4} />;
  return <Ban size={size} strokeWidth={2.4} />;
}

function NumChip({ n, big = false }: { n: number; big?: boolean }) {
  const c = pocketColor(n);
  return (
    <span
      className={`inline-flex items-center justify-center rounded-sm font-mono font-semibold text-white ${big ? 'h-9 min-w-9 px-2 text-[16px]' : 'h-6 min-w-6 px-1 text-[11px]'}`}
      style={{ background: POCKET_FILL[c], border: c === 'black' ? '1px solid #3a3a3a' : 'none' }}
      title={`${n} · ${CALL[pocketCall(n)].colorName} → ${CALL[pocketCall(n)].label}`}
    >
      {n}
    </span>
  );
}

const WheelFace = ({ winner }: { winner: number | null }) => {
  const pockets = useMemo(
    () =>
      WHEEL.map((n, i) => {
        const a = pocketAngle(i);
        return { n, i, a, c: pocketColor(n) };
      }),
    []
  );
  return (
    <>
      {/* number band + pocket floor */}
      {pockets.map(({ n, i, a, c }) => (
        <g key={n}>
          <path d={sector(a - POCKET_DEG / 2, a + POCKET_DEG / 2, 186, 206)} fill={POCKET_FILL[c]} stroke="#c9a85a" strokeWidth="0.8" />
          <path data-n={n} d={sector(a - POCKET_DEG / 2, a + POCKET_DEG / 2, 148, 186)} fill={POCKET_FILL[c]} opacity="0.7" stroke="#8a7340" strokeWidth="0.8" />
          <g transform={`rotate(${a})`}>
            <text y={-191} textAnchor="middle" fontFamily="Geist Mono, monospace" fontSize="12" fontWeight="600" fill="#fff">
              {n}
            </text>
          </g>
          <g transform={`rotate(${a})`}>
            <g transform="translate(0 -163) rotate(-90)">
              {c === 'green' ? (
                <text textAnchor="middle" fontFamily="Geist Mono, monospace" fontSize="6.6" fontWeight="700" fill="#fff" letterSpacing="0.3">
                  <tspan x="0" y="-1.5">KEIN</tspan>
                  <tspan x="0" y="6">TRADE</tspan>
                </text>
              ) : (
                <text textAnchor="middle" dominantBaseline="central" fontFamily="Geist Mono, monospace" fontSize="8" fontWeight="700" letterSpacing="0.4" fill={c === 'red' ? '#ffe2e2' : FX.long}>
                  {c === 'red' ? 'SHORT' : 'LONG'}
                </text>
              )}
            </g>
          </g>
          {winner === i && <path d={sector(a - POCKET_DEG / 2, a + POCKET_DEG / 2, 148, 206)} fill="none" stroke="#fff" strokeWidth="3" className="anim-bulb" style={{ ['--bulb-dur' as string]: '0.6s' }} />}
        </g>
      ))}
      {/* inner cone */}
      <circle r="148" fill="url(#rw-cone)" stroke="#8a7340" strokeWidth="2" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M-3 -118 L3 -118 L1.5 -30 L-1.5 -30Z" fill="url(#rw-gold)" />
          <circle cy={-122} r="6" fill="url(#rw-gold)" />
        </g>
      ))}
      <circle r="42" fill="url(#rw-hub)" stroke="#c9a85a" strokeWidth="2" />
      <circle r="18" fill="url(#rw-gold)" />
      <path d="M0 -36 L5 -14 L-5 -14Z M0 36 L5 14 L-5 14Z M-36 0 L-14 5 L-14 -5Z M36 0 L14 5 L14 -5Z" fill="url(#rw-gold)" />
    </>
  );
};

type Phase = 'idle' | 'spinning' | 'landed' | 'reveal';

export function Roulette({ soundOn }: { soundOn: boolean }) {
  const sound = useSound(soundOn);
  const [phase, setPhase] = useState<Phase>('idle');
  const [winIdx, setWinIdx] = useState<number | null>(null);
  const [history, setHistory] = useState<Spin[]>(loadHistory);
  const [seed, setSeed] = useState(0);
  const wheelRef = useRef<SVGGElement>(null);
  const ballRef = useRef<SVGGElement>(null);
  const ballDotRef = useRef<SVGGElement>(null);
  const wheelAngle = useRef(0);
  const ballAngle = useRef(-40);
  const rafRef = useRef(0);
  const skipRef = useRef(false);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clearAll = () => {
    cancelAnimationFrame(rafRef.current);
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearAll, []);

  const place = (w: number, b: number, r: number) => {
    wheelRef.current?.setAttribute('transform', `rotate(${w})`);
    ballRef.current?.setAttribute('transform', `rotate(${b})`);
    ballDotRef.current?.setAttribute('transform', `translate(0 ${-r})`);
  };
  useEffect(() => place(wheelAngle.current, ballAngle.current, R_TRACK), []);

  const spin = () => {
    if (phase === 'spinning' || phase === 'landed') return;
    clearAll();
    // the decision: one of 37 pockets, uniformly via Web Crypto. The animation just steers to it.
    const idx = spinPocket();
    const n = WHEEL[idx];
    setWinIdx(null);
    setPhase('spinning');
    sound.whoosh();

    const w0 = wheelAngle.current % 360;
    const wTravel = 360 * 3 + Math.random() * 180;
    const relEnd = pocketAngle(idx) + pocketJitter();
    // relative ball angle (ball minus wheel) must run counter-clockwise ~9 turns and end in the pocket
    const rel0raw = ballAngle.current - w0;
    let rel0 = relEnd + 360 * 9;
    rel0 = rel0 + (((rel0raw - rel0) % 360) + 360) % 360; // keep visual start continuous
    const settleAt = 0.8;
    const dropFrom = 0.52;
    let lastPocket = Math.floor(rel0 / POCKET_DEG);
    let lastClick = 0;
    const t0 = performance.now();
    skipRef.current = false;

    const frame = (now: number) => {
      const t = skipRef.current ? 1 : Math.min(1, (now - t0) / SPIN_MS);
      const w = w0 + wTravel * easeOutCubic(t);
      const u = Math.min(1, t / settleAt);
      const rel = rel0 - (rel0 - relEnd) * easeOutQuart(u);
      let r = R_TRACK;
      if (t > dropFrom) {
        const d = Math.min(1, (t - dropFrom) / (settleAt - dropFrom));
        const bounce = 16 * Math.abs(Math.sin(d * Math.PI * 3.5)) * (1 - d);
        r = R_TRACK - (R_TRACK - R_POCKET) * easeOutCubic(d) + bounce;
      }
      const b = w + rel;
      wheelAngle.current = w;
      ballAngle.current = b;
      place(w, b, r);
      const pIdx = Math.floor(rel / POCKET_DEG);
      if (pIdx !== lastPocket && t > dropFrom - 0.05 && t < settleAt + 0.02 && now - lastClick > 26) {
        sound.click(0.03 + 0.05 * (1 - u));
        lastClick = now;
      }
      lastPocket = pIdx;
      if (t < 1) rafRef.current = requestAnimationFrame(frame);
      else land(idx, n);
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  const land = (idx: number, n: number) => {
    setWinIdx(idx);
    setPhase('landed');
    const call = pocketCall(n);
    if (call === 'NONE') sound.sad();
    else sound.win(false);
    setHistory((h) => {
      const next = [{ n, at: new Date().toISOString() }, ...h].slice(0, 300);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
    later(() => {
      setSeed((s) => s + 1);
      setPhase('reveal');
    }, 1100);
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase === 'reveal') setPhase('idle');
      if ((e.key === ' ' || e.key === 'Enter') && phase === 'spinning') {
        e.preventDefault();
        skipRef.current = true;
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const last = history[0];
  const result = phase === 'reveal' && last ? last.n : null;
  const call = result != null ? pocketCall(result) : null;
  const counts = { LONG: 0, SHORT: 0, NONE: 0 } as Record<RouletteCall, number>;
  history.forEach((h) => counts[pocketCall(h.n)]++);
  const total = history.length;
  const spinning = phase === 'spinning';
  const pct = (k: number) => `${((k / POCKETS) * 100).toFixed(2).replace('.', ',')} %`;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="card relative overflow-hidden px-4 py-8 xl:col-span-2">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(55% 60% at 50% 45%, #1a3a2a55 0%, transparent 70%)' }} />
        <div className="relative mx-auto aspect-square w-[min(520px,100%,62vh)]">
          <svg viewBox="-260 -260 520 520" className="h-full w-full drop-shadow-[0_30px_50px_rgba(0,0,0,.9)]">
            <defs>
              <radialGradient id="rw-rim" r="0.5">
                <stop offset="0.82" stopColor="#2a1a0e" />
                <stop offset="0.92" stopColor="#4a2e17" />
                <stop offset="1" stopColor="#140b05" />
              </radialGradient>
              <radialGradient id="rw-cone" r="0.5">
                <stop offset="0" stopColor="#3b2614" />
                <stop offset="0.7" stopColor="#5a3a1e" />
                <stop offset="1" stopColor="#24160a" />
              </radialGradient>
              <radialGradient id="rw-hub" r="0.5">
                <stop offset="0" stopColor="#3a3a3a" />
                <stop offset="1" stopColor="#0c0c0c" />
              </radialGradient>
              <linearGradient id="rw-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#f7e3a1" />
                <stop offset="0.5" stopColor="#c9a85a" />
                <stop offset="1" stopColor="#7a5f28" />
              </linearGradient>
              <radialGradient id="rw-ball" cx="0.35" cy="0.35" r="0.65">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.6" stopColor="#dcdcdc" />
                <stop offset="1" stopColor="#8a8a8a" />
              </radialGradient>
            </defs>
            {/* bowl */}
            <circle r="256" fill="url(#rw-rim)" />
            <circle r="240" fill="#0b0b0b" stroke="#c9a85a" strokeWidth="1.5" />
            <circle r="207" fill="none" stroke="#c9a85a" strokeWidth="1.5" />
            {Array.from({ length: BULBS }, (_, i) => {
              const [x, y] = pt((360 / BULBS) * i, 248);
              return (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r="3.2"
                  fill={i % 2 ? '#f5b301' : '#fff3c4'}
                  className="anim-bulb"
                  style={{ ['--bulb-dur' as string]: spinning ? '0.5s' : '2.4s', animationDelay: `${(i / BULBS) * (spinning ? -0.5 : -2.4)}s`, filter: 'drop-shadow(0 0 4px #f5b301)' }}
                />
              );
            })}
            {/* deflectors on the ball track */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <g key={a} transform={`rotate(${a + 22.5})`}>
                <path d="M-5 -232 L0 -238 L5 -232 L0 -226Z" fill="url(#rw-gold)" />
              </g>
            ))}
            <g ref={wheelRef}>
              <WheelFace winner={phase === 'landed' || phase === 'reveal' ? winIdx : null} />
            </g>
            <g ref={ballRef}>
              <g ref={ballDotRef}>
                <circle r="8.5" fill="url(#rw-ball)" style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,.8))' }} />
              </g>
            </g>
          </svg>
        </div>
        <div className="relative mt-6 flex flex-col items-center gap-3">
          <div className="flex h-9 items-center gap-2 font-mono text-[13px] uppercase tracking-[0.25em] text-muted">
            {spinning ? (
              'Rien ne va plus …'
            ) : last ? (
              <>
                Letzte Zahl <NumChip n={last.n} big /> <span style={{ color: CALL[pocketCall(last.n)].color }}>{CALL[pocketCall(last.n)].label}</span>
              </>
            ) : (
              'Faites vos jeux'
            )}
          </div>
          <button className="btn btn-primary px-10 py-3 font-mono text-[15px] uppercase tracking-[0.25em] disabled:opacity-40" onClick={spin} disabled={spinning || phase === 'landed'}>
            Drehen
          </button>
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            {spinning ? <button className="hover:text-fg" onClick={() => (skipRef.current = true)}>Überspringen (Leertaste)</button> : 'Rot = Short · Schwarz = Long · 0 = kein Trade'}
          </div>
        </div>
      </div>

      <div className="card p-5">
        <div className="lbl">Einsätze</div>
        <div className="mt-3 space-y-2">
          {(
            [
              ['SHORT', 'Rot', POCKET_FILL.red, 18],
              ['LONG', 'Schwarz', POCKET_FILL.black, 18],
              ['NONE', '0 · Grün', POCKET_FILL.green, 1]
            ] as const
          ).map(([k, name, fill, cnt]) => (
            <div key={k} className="flex items-center justify-between rounded border border-line px-3 py-2">
              <span className="flex items-center gap-2.5">
                <span className="h-5 w-5 rounded-sm" style={{ background: fill, border: k === 'LONG' ? '1px solid #3a3a3a' : 'none' }} />
                <span className="text-[13px]">{name}</span>
                <span className="font-mono text-[13px] font-semibold" style={{ color: CALL[k].color }}>→ {CALL[k].label}</span>
              </span>
              <span className="num text-[12px] text-muted">{cnt}/37 · {pct(cnt)}</span>
            </div>
          ))}
        </div>

        <div className="lbl mt-5">Statistik ({total})</div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-sm bg-line">
          {total > 0 && (['SHORT', 'LONG', 'NONE'] as const).map((k) => <div key={k} style={{ width: `${(counts[k] / total) * 100}%`, background: CALL[k].color }} />)}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[12px]">
          <span style={{ color: FX.short }}>{counts.SHORT} Short</span>
          <span style={{ color: FX.long }}>{counts.LONG} Long</span>
          <span style={{ color: FX.none }}>{counts.NONE}× Null</span>
        </div>

        <div className="lbl mt-5">Letzte Zahlen</div>
        <div className="mt-2 flex flex-wrap gap-1">
          {history.slice(0, 40).map((h, i) => <NumChip key={i} n={h.n} />)}
          {!total && <span className="text-[12px] text-muted">Noch nicht gedreht</span>}
        </div>
        {total > 0 && (
          <button className="mt-3 text-[11px] text-muted hover:text-neg" onClick={() => { if (confirm('Verlauf löschen?')) { localStorage.removeItem(HISTORY_KEY); setHistory([]); } }}>
            Verlauf löschen
          </button>
        )}
      </div>

      {phase === 'reveal' && result != null && call && (
        <div className="anim-screen-shake fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-black/95 backdrop-blur-sm">
          <button className="absolute right-5 top-5 rounded p-2 text-muted hover:text-fg" onClick={() => setPhase('idle')} aria-label="Schließen">
            <X size={22} />
          </button>
          <div className="anim-flash pointer-events-none absolute inset-0" style={{ background: CALL[call].color }} />
          <div className="anim-rays pointer-events-none absolute left-1/2 top-1/2 h-[1400px] w-[1400px] opacity-25" style={{ background: `repeating-conic-gradient(${CALL[call].color}55 0deg 8deg, transparent 8deg 22deg)`, maskImage: 'radial-gradient(circle, black 0%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 60%)' }} />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${CALL[call].color}55 0%, transparent 65%)` }} />
          <Particles color={CALL[call].color} seed={seed} />
          <div className="anim-reveal-pop relative flex flex-col items-center text-center">
            <div className="flex items-center gap-3 font-mono text-[13px] uppercase tracking-[0.4em] text-muted">
              <NumChip n={result} big /> {CALL[call].colorName}
            </div>
            <div className="mt-4" style={{ color: CALL[call].color, filter: `drop-shadow(0 0 30px ${CALL[call].color})` }}>
              <CallIcon call={call} size={104} />
            </div>
            <div
              className="mt-2 font-mono font-bold leading-none tracking-[0.06em]"
              style={{ fontSize: call === 'NONE' ? 'clamp(56px, 10vw, 130px)' : 'clamp(84px, 16vw, 190px)', color: '#fff', textShadow: `0 0 30px ${CALL[call].color}, 0 0 80px ${CALL[call].color}, 0 6px 0 ${CALL[call].color}` }}
            >
              {CALL[call].label}
            </div>
            <div className="mt-5 text-[15px] text-muted">{CALL[call].line}</div>
            <div className="mt-8 flex gap-3">
              <button className="btn btn-primary px-6 py-2.5 font-mono uppercase tracking-[0.2em]" onClick={() => { setPhase('idle'); later(spin, 60); }}>
                Nochmal
              </button>
              <button className="btn px-6 py-2.5" onClick={() => setPhase('idle')}>Schließen</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
