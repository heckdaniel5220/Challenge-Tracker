import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { FX, RevealOverlay, useSound } from './fx';
import { cryptoRandom, pickSide, type Side } from '../../lib/caseRandom';
import { cryptoInt } from '../../lib/roulette';

const HISTORY_KEY = 'pl-cracky-history';

const IDLE_LINES = [
  'Ey … Chef … hast du \u2019nen Stein für mich?',
  'Gib mir was, ich sag dir, wohin der Markt geht.',
  'Ich hab 2008 vorhergesagt. Glaub ich.',
  'Mein Broker ist ein Taubenschwarm.',
  'Ich seh Kerzen, Bruder. Überall Kerzen.',
  'Ein Stein und ich les dir den Orderflow vor.'
];
const MUMBLES = [
  'Die Kerzen … sie reden mit mir …',
  'Fibonacci … überall Fibonacci …',
  'Powell ruft mich gerade an …',
  'Ich BIN der Orderflow.',
  'Volumen … so viel Volumen …',
  'RSI 420, Bruder …',
  'Die Wale singen …',
  'Ich seh die Liquidität!!',
  'Elliott-Welle 7 von 5 …',
  'Der VWAP hat Augen …',
  'Wer hat die Charts bunt gemacht?!'
];
const QUOTES: Record<Side, string[]> = {
  LONG: ['Nur grüne Kerzen, Bruder. Bis zum Mond.', 'Die Wale kaufen. Ich hab sie flüstern gehört.', 'Hoch, Mann. Alles geht hoch. Ich auch.', 'Der Bulle hat mir zugezwinkert.'],
  SHORT: ['Alles rot. Alles fällt. Wie ich gestern.', 'Die Bären sind in meinem Kopf, Mann.', 'Runter, Bruder. Ganz tief runter.', 'Ich hab den Boden gesehen. Er ist tiefer.']
};

interface Vision {
  side: Side;
  conf: number;
  quote: string;
  at: string;
}
const loadHistory = (): Vision[] => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
};
const pickOne = <T,>(a: T[]) => a[Math.floor(cryptoRandom() * a.length)];

type Phase = 'idle' | 'feeding' | 'smoking' | 'trip' | 'vision' | 'reveal';

// stage geometry (px)
const STAGE_W = 660;
const STAGE_H = 430;
const CR_X = 40;
const CR_Y = 30;
const HAND = { x: CR_X + 268, y: CR_Y + 246 };
const ROCK_HOME = { x: 520, y: 318 };

function Rock({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ filter: 'drop-shadow(0 0 10px #bfe8ff)' }}>
      <defs>
        <linearGradient id="rk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#dfe9ee" />
          <stop offset="1" stopColor="#9fb3bd" />
        </linearGradient>
      </defs>
      <path d="M8 22 L14 9 L27 7 L35 18 L30 32 L15 34 Z" fill="url(#rk)" stroke="#7d929c" strokeWidth="1" />
      <path d="M14 9 L20 20 L27 7 M20 20 L35 18 M20 20 L15 34 M20 20 L8 22" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="0.8" fill="none" />
      <path d="M31 3 l1 3 3 1 -3 1 -1 3 -1 -3 -3 -1 3 -1z" fill="#fff" />
    </svg>
  );
}

function CrackyFigure({ phase, side, rockInHand }: { phase: Phase; side: Side | null; rockInHand: boolean }) {
  const tripping = phase === 'smoking' || phase === 'trip';
  const vision = phase === 'vision' || phase === 'reveal';
  const sc = side === 'SHORT' ? FX.short : FX.long;
  const armAngle = vision ? (side === 'LONG' ? -42 : 95) : phase === 'smoking' ? -38 : 0;
  const stubble = Array.from({ length: 46 }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 30 + ((i * 7) % 24);
    return [150 + Math.sin(a) * r * 0.95, 196 + Math.abs(Math.cos(a)) * r * 0.55] as const;
  });
  const Eye = ({ cx, dx, dy }: { cx: number; dx: number; dy: number }) => (
    <g>
      <ellipse cx={cx} cy={158} rx={tripping || vision ? 20 : 17} ry={tripping || vision ? 19 : 14} fill="#fbf3e4" stroke="#3a2a1e" strokeWidth="2" />
      <path d={`M${cx - 15} ${158} q5 -3 8 1 M${cx + 15} ${156} q-6 2 -8 -2 M${cx - 10} ${166} q4 -4 7 -1`} stroke="#d8343a" strokeWidth="1" fill="none" opacity="0.8" />
      {tripping ? (
        <g>
          <circle cx={cx} cy={158} r="13" fill="#111" />
          <path d={`M${cx} 158 m0 -1 a1 1 0 1 1 0 2 a3 3 0 1 1 0 -6 a5 5 0 1 1 0 10 a7 7 0 1 1 0 -14 a9 9 0 1 1 0 18`} fill="none" stroke="#fff" strokeWidth="1.6">
            <animateTransform attributeName="transform" type="rotate" from={`0 ${cx} 158`} to={`${cx === 125 ? 360 : -360} ${cx} 158`} dur="0.9s" repeatCount="indefinite" />
          </path>
        </g>
      ) : vision ? (
        <circle cx={cx} cy={156} r="10" fill={sc} style={{ filter: `drop-shadow(0 0 8px ${sc})` }} />
      ) : (
        <circle cx={cx + dx} cy={158 + dy} r="4.5" fill="#111" />
      )}
      <path d={`M${cx - 17} ${176} q17 9 34 0`} stroke="#7d5a7a" strokeWidth="3" fill="none" opacity="0.7" />
    </g>
  );
  return (
    <svg width="320" height="400" viewBox="0 0 320 400" className="overflow-visible">
      {/* body */}
      <path d="M62 400 C62 312 96 268 150 262 C204 268 238 312 238 400 Z" fill="#2b2f36" stroke="#15171b" strokeWidth="2" />
      <path d="M110 268 C120 300 180 300 190 268" fill="#23262c" />
      <path d="M134 290 L130 330 M166 290 L170 330" stroke="#bfbfbf" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M90 340 l14 -6 M200 352 l12 4 M120 372 l10 -2" stroke="#3d424b" strokeWidth="3" />
      {/* left arm hanging */}
      <path d="M78 300 C58 330 60 360 70 392" stroke="#2b2f36" strokeWidth="26" strokeLinecap="round" fill="none" />
      {/* right arm, rotates around shoulder */}
      <g style={{ transform: `rotate(${armAngle}deg)`, transformOrigin: '222px 296px', transition: 'transform .35s cubic-bezier(.3,1.5,.5,1)' }}>
        <path d="M222 296 C240 290 252 276 262 258" stroke="#2b2f36" strokeWidth="24" strokeLinecap="round" fill="none" />
        <g transform="translate(268 246)">
          <ellipse rx="15" ry="13" fill="#d9a77c" stroke="#8a5a3a" strokeWidth="1.5" />
          {vision ? (
            <path d="M4 -10 L10 -34" stroke="#d9a77c" strokeWidth="7" strokeLinecap="round" />
          ) : (
            <path d="M-12 -8 l-6 -8 M-4 -12 l-2 -10 M5 -12 l3 -10 M12 -7 l7 -7" stroke="#d9a77c" strokeWidth="6" strokeLinecap="round" />
          )}
          {rockInHand && (
            <g transform="translate(-10 -18) scale(0.55)">
              <path d="M8 22 L14 9 L27 7 L35 18 L30 32 L15 34 Z" fill="#eef5f8" stroke="#7d929c" />
            </g>
          )}
        </g>
      </g>
      {/* neck */}
      <rect x="132" y="222" width="36" height="40" fill="#c99369" />
      {/* ears */}
      <ellipse cx="88" cy="166" rx="10" ry="15" fill="#d9a77c" stroke="#8a5a3a" strokeWidth="1.5" />
      <ellipse cx="212" cy="166" rx="10" ry="15" fill="#d9a77c" stroke="#8a5a3a" strokeWidth="1.5" />
      {/* hair spikes */}
      <path d="M86 132 l-18 -6 l10 14 l-16 4 l18 8 M214 132 l18 -8 l-8 14 l16 2 l-18 10" fill="#4a3424" stroke="#2a1d14" strokeWidth="1.5" />
      {/* face */}
      <ellipse cx="150" cy="168" rx="62" ry="72" fill="#d9a77c" stroke="#8a5a3a" strokeWidth="2" />
      {stubble.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.1" fill="#5a3f2c" opacity="0.55" />
      ))}
      {/* brows */}
      <path d={tripping || vision ? 'M104 130 L142 138 M158 138 L196 128' : 'M106 140 L142 134 M158 136 L194 142'} stroke="#3a281b" strokeWidth="5" strokeLinecap="round" />
      <Eye cx={125} dx={-6} dy={-4} />
      <Eye cx={175} dx={5} dy={4} />
      {/* nose */}
      <path d="M150 166 C146 182 140 190 148 194 C152 196 158 194 156 188" fill="none" stroke="#8a5a3a" strokeWidth="2.5" />
      <ellipse cx="139" cy="196" rx="5" ry="3" fill="#e07b6a" opacity="0.5" />
      {/* mouth */}
      {phase === 'idle' || phase === 'feeding' ? (
        <g>
          <path d="M122 210 C138 222 166 222 182 206 C170 214 136 216 122 210Z" fill="#5a2220" stroke="#3a1a14" strokeWidth="2" />
          <rect x="138" y="211" width="7" height="6" fill="#f4e9a8" />
          <rect x="152" y="211" width="7" height="6" fill="#f4e9a8" />
          <rect x="161" y="210" width="6" height="5" fill="#c9b85a" />
        </g>
      ) : phase === 'smoking' ? (
        <ellipse cx="150" cy="214" rx="7" ry="5" fill="#3a1a14" />
      ) : (
        <g>
          <ellipse cx="150" cy="216" rx={vision ? 24 : 16} ry={vision ? 18 : 13} fill="#3a1416" stroke="#2a0d0d" strokeWidth="2" />
          <rect x="138" y="200" width="8" height="7" fill="#f4e9a8" />
          <rect x="154" y="200" width="8" height="7" fill="#f4e9a8" />
          <ellipse cx="152" cy={vision ? 226 : 222} rx="9" ry="5" fill="#d0606a" />
        </g>
      )}
      {/* beanie */}
      <path d="M86 132 C86 70 214 70 214 132 Z" fill="#b3261e" stroke="#6a120e" strokeWidth="2" />
      <path d="M100 96 l6 34 M120 84 l3 46 M140 80 l1 50 M160 80 l-1 50 M180 84 l-3 46 M200 96 l-6 34" stroke="#8e1c16" strokeWidth="2" />
      <rect x="82" y="122" width="136" height="20" rx="8" fill="#c8342b" stroke="#6a120e" strokeWidth="2" />
      <circle cx="150" cy="70" r="13" fill="#e9e1d2" stroke="#9a907e" strokeWidth="1.5" />
      <path d="M192 126 l10 8 M100 128 l-6 9" stroke="#6a120e" strokeWidth="2" />
    </svg>
  );
}

export function Cracky({ soundOn }: { soundOn: boolean }) {
  const sound = useSound(soundOn);
  const [phase, setPhase] = useState<Phase>('idle');
  const [line, setLine] = useState(() => pickOne(IDLE_LINES));
  const [lineKey, setLineKey] = useState(0);
  const [vision, setVision] = useState<Vision | null>(null);
  const [history, setHistory] = useState<Vision[]>(loadHistory);
  const [rock, setRock] = useState(ROCK_HOME);
  const [rockAnim, setRockAnim] = useState(true);
  const [seed, setSeed] = useState(0);
  const [puffs, setPuffs] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clearAll = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearAll, []);

  const say = (t: string) => {
    setLine(t);
    setLineKey((k) => k + 1);
  };

  // idle chatter
  useEffect(() => {
    if (phase !== 'idle') return;
    const id = window.setInterval(() => say(pickOne(IDLE_LINES)), 3800);
    return () => clearInterval(id);
  }, [phase]);

  const feed = () => {
    if (phaseRef.current !== 'idle') return;
    phaseRef.current = 'feeding';
    clearAll();
    // the decision, 50/50 via Web Crypto. Everything after this is theatre.
    const side = pickSide();
    const v: Vision = { side, conf: 69 + cryptoInt(352), quote: pickOne(QUOTES[side]), at: new Date().toISOString() };
    setVision(v);
    setRockAnim(true);
    setRock({ x: HAND.x - 22, y: HAND.y - 40 });
    setPhase('feeding');
    say('Oh ja … OH JA …');
    later(() => {
      setPhase('smoking');
      setRockAnim(false);
      setRock(ROCK_HOME);
      say('*knister knister*');
      for (let i = 0; i < 10; i++) later(() => sound.click(0.06), i * 70);
      setPuffs((p) => p + 1);
    }, 480);
    later(() => {
      setPhase('trip');
      sound.anticipation();
      const lines = [...MUMBLES].sort(() => cryptoRandom() - 0.5).slice(0, 6);
      lines.forEach((m, i) => later(() => { say(m); sound.whoosh(); }, i * 620));
    }, 1500);
    later(() => {
      setPhase('vision');
      say(`${side}!!!`);
      sound.win(true);
    }, 1500 + 6 * 620);
    later(() => {
      setHistory((h) => {
        const n = [v, ...h].slice(0, 200);
        localStorage.setItem(HISTORY_KEY, JSON.stringify(n));
        return n;
      });
      setSeed((s) => s + 1);
      setPhase('reveal');
    }, 1500 + 6 * 620 + 1200);
  };

  const reset = () => {
    clearAll();
    setPhase('idle');
    setRockAnim(true);
    setRock(ROCK_HOME);
    say(pickOne(['Mehr. Ich brauch mehr.', 'War das gut? Ich weiß nix mehr.', 'Noch einen, dann sag ich dir die Lottozahlen.']));
  };

  // ----- drag the rock -----
  const onDown = (e: RPointerEvent) => {
    if (phase !== 'idle') return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const s = stageRef.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - s.left - rock.x, dy: e.clientY - s.top - rock.y };
    setRockAnim(false);
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current) return;
    const s = stageRef.current!.getBoundingClientRect();
    setRock({ x: e.clientX - s.left - drag.current.dx, y: e.clientY - s.top - drag.current.dy });
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    const cx = rock.x + 22;
    const cy = rock.y + 22;
    const overCracky = cx > CR_X && cx < CR_X + 320 && cy > CR_Y && cy < CR_Y + 400;
    if (overCracky || Math.hypot(cx - HAND.x, cy - HAND.y) < 120) feed();
    else {
      setRockAnim(true);
      setRock(ROCK_HOME);
      if (Math.hypot(rock.x - ROCK_HOME.x, rock.y - ROCK_HOME.y) > 20) say('Ey! Hier her damit!');
    }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (phase === 'reveal' && e.key === 'Escape') reset();
      if ((e.key === ' ' || e.key === 'Enter') && phase === 'idle') {
        e.preventDefault();
        feed();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const tripping = phase === 'smoking' || phase === 'trip';
  const longs = history.filter((h) => h.side === 'LONG').length;
  const shorts = history.length - longs;
  const vColor = vision?.side === 'SHORT' ? FX.short : FX.long;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="card relative overflow-hidden xl:col-span-2">
        {/* background: alley at night, goes psychedelic while tripping */}
        <div className={`absolute inset-0 ${tripping ? 'anim-trip' : ''}`}>
          <div className="absolute inset-0" style={{ background: tripping ? 'conic-gradient(from 0deg at 35% 45%, #ff2d95, #ffd400, #2dff8a, #2db4ff, #b52dff, #ff2d95)' : 'radial-gradient(70% 60% at 30% 40%, #1d1f2a 0%, #0a0a0c 70%)', opacity: tripping ? 0.55 : 1, transition: 'opacity .4s' }} />
          {tripping && <div className="anim-spin absolute left-[35%] top-[45%] h-[1400px] w-[1400px] -translate-x-1/2 -translate-y-1/2 opacity-40" style={{ ['--spin-dur' as string]: '3s', background: 'repeating-conic-gradient(#000 0deg 10deg, transparent 10deg 20deg)' }} />}
          {!tripping && (
            <>
              <div className="absolute bottom-0 left-0 right-0 h-24" style={{ background: 'linear-gradient(180deg, transparent, #050505)' }} />
              <div className="absolute right-10 top-8 h-24 w-16 rounded-sm border border-[#2a2a33] bg-[#111219]" />
              <div className="absolute right-14 top-12 h-3 w-8 bg-[#f5d77a]/50 blur-[2px]" />
              <div className="absolute left-[46%] top-0 h-40 w-px bg-[#333]" />
              <div className="absolute left-[46%] top-40 h-10 w-10 -translate-x-1/2 rounded-full bg-[#f5d77a] opacity-30 blur-xl" />
            </>
          )}
        </div>
        {phase === 'vision' && <div className="anim-flash pointer-events-none absolute inset-0 z-20" style={{ background: vColor }} />}

        <div className="relative overflow-x-auto">
          <div ref={stageRef} className="relative mx-auto select-none" style={{ width: STAGE_W, height: STAGE_H + 40 }}>
            {/* Cracky */}
            <div className="absolute" style={{ left: CR_X, top: CR_Y + 10 }}>
              <div className={phase === 'trip' || phase === 'smoking' ? 'anim-jitter' : phase === 'vision' ? 'anim-screen-shake' : 'anim-fidget'}>
                <CrackyFigure phase={phase} side={vision?.side ?? null} rockInHand={phase === 'smoking'} />
              </div>
              {/* smoke */}
              {phase === 'smoking' &&
                Array.from({ length: 8 }, (_, i) => (
                  <span
                    key={`${puffs}-${i}`}
                    className="anim-particle absolute rounded-full bg-white/60 blur-md"
                    style={{ left: 160, top: 200, width: 30 + i * 6, height: 30 + i * 6, ['--dx' as string]: `${(i - 4) * 22}px`, ['--dy' as string]: `${-120 - i * 18}px`, ['--rot' as string]: '0deg', ['--dur' as string]: `${1.2 + i * 0.12}s` }}
                  />
                ))}
            </div>

            {/* speech bubble */}
            <div className="absolute z-10" style={{ left: CR_X + 250, top: 8, maxWidth: 330 }}>
              <div
                key={lineKey}
                className="anim-mumble relative rounded-2xl border-2 px-4 py-3 font-mono text-[15px] font-semibold leading-snug"
                style={{
                  background: phase === 'vision' ? vColor : '#f4f1ea',
                  color: phase === 'vision' ? '#000' : '#151515',
                  borderColor: '#151515',
                  fontSize: phase === 'vision' ? 34 : 15,
                  transform: tripping ? `rotate(${(lineKey % 2 ? 1 : -1) * 3}deg)` : undefined
                }}
              >
                {line}
                <span className="absolute -bottom-[14px] left-8 h-0 w-0 border-x-[10px] border-t-[14px] border-x-transparent" style={{ borderTopColor: '#151515' }} />
              </div>
            </div>

            {/* dish */}
            <div className="absolute rounded-[50%] border border-[#444]" style={{ left: ROCK_HOME.x - 28, top: ROCK_HOME.y + 30, width: 100, height: 26, background: 'radial-gradient(ellipse, #2a2a2a, #111)' }} />
            <div className="absolute font-mono text-[10px] uppercase tracking-[0.2em] text-muted" style={{ left: ROCK_HOME.x - 46, top: ROCK_HOME.y + 66, width: 140, textAlign: 'center' }}>
              {phase === 'idle' ? 'zu Cracky ziehen' : '\u00a0'}
            </div>
            {/* rock */}
            <div
              role="button"
              aria-label="Stein geben"
              tabIndex={0}
              className={`absolute z-10 touch-none ${phase === 'idle' ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
              style={{
                left: rock.x,
                top: rock.y,
                opacity: phase === 'smoking' || phase === 'trip' || phase === 'vision' || phase === 'reveal' ? 0 : 1,
                transition: rockAnim ? 'left .45s cubic-bezier(.5,-0.3,.6,1.2), top .45s cubic-bezier(.3,-0.8,.6,1), opacity .2s' : 'opacity .2s'
              }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <div className={phase === 'idle' ? 'anim-case-idle' : ''}>
                <Rock />
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-line bg-black/60 px-4 py-4 text-center backdrop-blur-sm">
          <button className="btn btn-primary px-10 py-3 font-mono text-[15px] uppercase tracking-[0.25em] disabled:opacity-40" onClick={feed} disabled={phase !== 'idle'}>
            Stein geben
          </button>
          <div className="mt-2 font-mono text-[11px] uppercase tracking-wider text-muted">Stein per Drag & Drop zu Cracky ziehen, Button oder Leertaste</div>
        </div>
      </div>

      <div className="card p-5">
        <div className="lbl">Cracky</div>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          Hauptberuflicher Marktprophet, wohnhaft hinter der Börse. Bekommt einen Stein, hat eine Vision, ruft LONG oder SHORT. Die Richtung ist 50/50 per Web Crypto, die Konfidenz (69–420 %) ist frei erfunden.
        </p>

        <div className="lbl mt-5">Statistik</div>
        <div className="mt-1 grid grid-cols-3 gap-2 font-mono text-[12px]">
          <div><div className="text-muted">Steine</div><div className="text-[15px]">{history.length}</div></div>
          <div><div className="text-muted">Long</div><div className="text-[15px]" style={{ color: FX.long }}>{longs}</div></div>
          <div><div className="text-muted">Short</div><div className="text-[15px]" style={{ color: FX.short }}>{shorts}</div></div>
        </div>

        <div className="lbl mt-5">Letzte Visionen</div>
        <div className="mt-2 space-y-1.5">
          {history.slice(0, 8).map((h, i) => (
            <div key={i} className="rounded border border-line px-2.5 py-1.5 text-[12px]">
              <div className="flex items-center justify-between font-mono">
                <span className="flex items-center gap-1 font-semibold" style={{ color: h.side === 'LONG' ? FX.long : FX.short }}>
                  {h.side === 'LONG' ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {h.side}
                </span>
                <span className="text-muted">{h.conf} % · {new Date(h.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="mt-0.5 text-muted">„{h.quote}“</div>
            </div>
          ))}
          {!history.length && <span className="text-[12px] text-muted">Cracky wartet noch auf seinen ersten Stein.</span>}
        </div>
        {history.length > 0 && (
          <button className="mt-3 text-[11px] text-muted hover:text-neg" onClick={() => { if (confirm('Verlauf löschen?')) { localStorage.removeItem(HISTORY_KEY); setHistory([]); } }}>
            Verlauf löschen
          </button>
        )}
      </div>

      {phase === 'reveal' && vision && (
        <RevealOverlay
          color={vColor}
          seed={seed}
          icon={vision.side === 'LONG' ? <TrendingUp size={104} strokeWidth={2.4} /> : <TrendingDown size={104} strokeWidth={2.4} />}
          kicker={<span>Cracky sagt · Konfidenz {vision.conf} %</span>}
          title={vision.side}
          line={`„${vision.quote}“`}
          onAgain={() => {
            reset();
            later(feed, 80);
          }}
          onClose={reset}
        />
      )}
    </div>
  );
}
