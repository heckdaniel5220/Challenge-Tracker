import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TrendingDown, TrendingUp, Volume2, VolumeX, X } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { useSettings, updateSettings } from '../state/settings';
import { buildReel, cryptoRandom, easeOutQuint, landingOffset, pickSide, pickTier, WIN_INDEX, type ReelItem, type Side, type Tier } from '../lib/caseRandom';

const TIER: Record<Tier, { label: string; drop: string; color: string; chance: string }> = {
  common: { label: 'Standard', drop: 'Standard-Drop', color: '#9a9a9a', chance: '70 %' },
  rare: { label: 'Selten', drop: 'Seltener Drop', color: '#4b8bff', chance: '20 %' },
  epic: { label: 'Episch', drop: 'Epischer Drop', color: '#b45cff', chance: '8 %' },
  legendary: { label: 'Legendär', drop: 'Legendärer Drop', color: '#f5b301', chance: '2 %' }
};
const SIDE_COLOR: Record<Side, string> = { LONG: '#34d378', SHORT: '#ff4d4f' };

const ITEM_W = 168;
const GAP = 10;
const STEP = ITEM_W + GAP;
const SPIN_MS = 7600;

interface HistoryEntry {
  side: Side;
  tier: Tier;
  at: string;
}
const HISTORY_KEY = 'pl-case-history';
const loadHistory = (): HistoryEntry[] => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
};

// ---------- sound (Web Audio, no files) ----------
function useSound(enabled: boolean) {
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
    win: (legend: boolean) => {
      const notes = legend ? [523, 659, 784, 1047, 1319] : [440, 554, 659, 880];
      notes.forEach((f, i) => tone(f, 0.5, 'triangle', 0.09, i * 0.09));
      tone(60, 0.6, 'sine', 0.2, 0, 40);
    }
  };
}

// ---------- visuals ----------
function SideIcon({ side, size = 40 }: { side: Side; size?: number }) {
  return side === 'LONG' ? <TrendingUp size={size} strokeWidth={2.4} /> : <TrendingDown size={size} strokeWidth={2.4} />;
}

function ItemCard({ item, highlight = false, dim = false }: { item: ReelItem; highlight?: boolean; dim?: boolean }) {
  const t = TIER[item.tier];
  const c = SIDE_COLOR[item.side];
  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-md border transition-all duration-500 ${highlight ? 'anim-win-pulse z-10 scale-110' : ''} ${dim ? 'opacity-25' : ''}`}
      style={{
        width: ITEM_W,
        height: 150,
        borderColor: highlight ? t.color : 'rgb(var(--line))',
        background: `radial-gradient(120% 90% at 50% 110%, ${t.color}40 0%, transparent 60%), linear-gradient(180deg, rgb(var(--panel2)) 0%, rgb(var(--panel)) 100%)`,
        ['--glow' as string]: `${t.color}99`
      }}
    >
      {(item.tier === 'epic' || item.tier === 'legendary') && <div className="absolute inset-0 opacity-30" style={{ background: `repeating-linear-gradient(135deg, ${t.color}22 0 6px, transparent 6px 14px)` }} />}
      <div style={{ color: c, filter: `drop-shadow(0 0 10px ${c}aa)` }}>
        <SideIcon side={item.side} size={46} />
      </div>
      <div className="mt-2 font-mono text-[22px] font-semibold tracking-[0.12em]" style={{ color: c }}>
        {item.side}
      </div>
      <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: t.color }}>
        {t.label}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[5px]" style={{ background: t.color, boxShadow: `0 0 18px ${t.color}` }} />
    </div>
  );
}

function CaseBox({ shaking, onClick }: { shaking: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} disabled={!onClick} className={`relative mx-auto block ${shaking ? 'anim-case-shake' : 'anim-case-idle'}`} aria-label="Case öffnen">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 blur-3xl" style={{ background: 'radial-gradient(circle, #34d37855 0%, #ff4d4f33 45%, transparent 70%)' }} />
      <svg width="300" height="230" viewBox="0 0 300 230" className="relative drop-shadow-[0_30px_40px_rgba(0,0,0,.8)]">
        <defs>
          <linearGradient id="cb-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d1d1d" />
            <stop offset="1" stopColor="#070707" />
          </linearGradient>
          <linearGradient id="cb-lid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a2a2a" />
            <stop offset="1" stopColor="#111" />
          </linearGradient>
          <linearGradient id="cb-split" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#34d378" />
            <stop offset="0.5" stopColor="#f5f5f5" />
            <stop offset="1" stopColor="#ff4d4f" />
          </linearGradient>
        </defs>
        <rect x="20" y="70" width="260" height="150" rx="10" fill="url(#cb-body)" stroke="#2c2c2c" strokeWidth="2" />
        <rect x="10" y="40" width="280" height="44" rx="8" fill="url(#cb-lid)" stroke="#333" strokeWidth="2" />
        <rect x="10" y="80" width="280" height="4" fill="url(#cb-split)" opacity="0.9" />
        <rect x="128" y="62" width="44" height="40" rx="5" fill="#0c0c0c" stroke="#444" strokeWidth="2" />
        <circle cx="150" cy="82" r="6" fill="#f5f5f5" />
        <path d="M60 190 L95 150 L120 168 L150 128" fill="none" stroke="#34d378" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M150 128 L180 160 L205 142 L240 190" fill="none" stroke="#ff4d4f" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="150" y="212" textAnchor="middle" fontFamily="Geist Mono, monospace" fontSize="13" letterSpacing="5" fill="#8a8a8a">
          LONG / SHORT
        </text>
        <rect x="20" y="88" width="10" height="132" fill="#ffffff08" />
      </svg>
    </button>
  );
}

function Particles({ color, seed }: { color: string; seed: number }) {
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

type Phase = 'idle' | 'shaking' | 'spinning' | 'landed' | 'reveal';

export default function CaseOpeningPage() {
  const settings = useSettings();
  const soundOn = settings.caseSound !== false;
  const sound = useSound(soundOn);
  const [phase, setPhase] = useState<Phase>('idle');
  const [reel, setReel] = useState<ReelItem[]>([]);
  const [result, setResult] = useState<ReelItem | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [blip, setBlip] = useState(0);
  const [seed, setSeed] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const skipRef = useRef(false);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clearAll = () => {
    cancelAnimationFrame(rafRef.current);
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearAll, []);

  const finish = useCallback((res: ReelItem) => {
    setPhase('landed');
    sound.win(res.tier === 'legendary');
    const entry = { side: res.side, tier: res.tier, at: new Date().toISOString() };
    setHistory((h) => {
      const n = [entry, ...h].slice(0, 200);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(n));
      return n;
    });
    later(() => {
      setSeed((s) => s + 1);
      setPhase('reveal');
    }, 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn]);

  const spin = (res: ReelItem, items: ReelItem[]) => {
    const view = viewRef.current;
    const track = trackRef.current;
    if (!view || !track) return;
    const center = view.clientWidth / 2;
    const startX = center - (3 * STEP + ITEM_W / 2);
    const endX = center - (WIN_INDEX * STEP + landingOffset() * ITEM_W);
    let lastIdx = -1;
    let lastTick = 0;
    const t0 = performance.now();
    skipRef.current = false;
    const frame = (now: number) => {
      const p = skipRef.current ? 1 : Math.min(1, (now - t0) / SPIN_MS);
      const x = startX + (endX - startX) * easeOutQuint(p);
      track.style.transform = `translate3d(${x}px,0,0)`;
      const idx = Math.floor((center - x) / STEP);
      if (idx !== lastIdx) {
        lastIdx = idx;
        if (now - lastTick > 28 && p < 1) {
          lastTick = now;
          sound.tick(1 - p);
          setBlip((b) => b + 1);
        }
      }
      if (p < 1) rafRef.current = requestAnimationFrame(frame);
      else finish(res);
    };
    void items;
    rafRef.current = requestAnimationFrame(frame);
  };

  const open = () => {
    clearAll();
    // the decision: Web Crypto, 50/50 – everything after this is show
    const res: ReelItem = { side: pickSide(), tier: pickTier() };
    const items = buildReel(res);
    setResult(res);
    setReel(items);
    setPhase('shaking');
    sound.rumble();
    later(() => {
      sound.open();
      setPhase('spinning');
      requestAnimationFrame(() => requestAnimationFrame(() => spin(res, items)));
    }, 1150);
  };

  const close = () => {
    clearAll();
    setPhase('idle');
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'idle') close();
      if ((e.key === ' ' || e.key === 'Enter') && phase !== 'idle' && phase !== 'reveal') {
        e.preventDefault();
        skipRef.current = true;
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const longs = history.filter((h) => h.side === 'LONG').length;
  const shorts = history.length - longs;
  let streak = 0;
  for (const h of history) {
    if (h.side === history[0]?.side) streak++;
    else break;
  }
  const overlay = phase !== 'idle';
  const rc = result ? SIDE_COLOR[result.side] : '#fff';
  const tc = result ? TIER[result.tier].color : '#fff';

  return (
    <div>
      <PageHeader
        title="Long/Short-Case"
        sub="Kiste öffnen, Zufall entscheidet die Richtung. 50/50 per Web Crypto (crypto.getRandomValues)."
        actions={
          <button className="btn" onClick={() => updateSettings({ caseSound: !soundOn })} title="Sound">
            {soundOn ? <Volume2 size={15} className="mr-1.5 inline" /> : <VolumeX size={15} className="mr-1.5 inline" />}
            Sound {soundOn ? 'an' : 'aus'}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card relative overflow-hidden px-6 py-10 xl:col-span-2">
          <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: 'radial-gradient(60% 60% at 50% 40%, #ffffff10 0%, transparent 70%)' }} />
          <CaseBox shaking={false} onClick={open} />
          <div className="relative z-10 mt-8 text-center">
            <button className="btn btn-primary px-10 py-3 font-mono text-[15px] uppercase tracking-[0.25em]" onClick={open}>
              Case öffnen
            </button>
            <div className="mt-3 font-mono text-[11px] uppercase tracking-wider text-muted">Leertaste/Enter überspringt die Animation · Esc schließt</div>
          </div>
        </div>

        <div className="card p-5">
          <div className="lbl">Mögliche Drops</div>
          <div className="mt-3 flex justify-center gap-3">
            <div className="scale-[0.8] origin-top"><ItemCard item={{ side: 'LONG', tier: 'rare' }} /></div>
            <div className="scale-[0.8] origin-top"><ItemCard item={{ side: 'SHORT', tier: 'epic' }} /></div>
          </div>
          <div className="-mt-4 grid grid-cols-2 text-center font-mono text-[12px]">
            <span style={{ color: SIDE_COLOR.LONG }}>LONG 50 %</span>
            <span style={{ color: SIDE_COLOR.SHORT }}>SHORT 50 %</span>
          </div>
          <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12px]">
            {(Object.keys(TIER) as Tier[]).map((t) => (
              <div key={t} className="flex items-center justify-between">
                <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: TIER[t].color }} />{TIER[t].label}</span>
                <span className="num text-muted">{TIER[t].chance} · nur Optik</span>
              </div>
            ))}
          </div>

          <div className="lbl mt-5">Statistik ({history.length})</div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-sm bg-line">
            {history.length > 0 && (
              <>
                <div style={{ width: `${(longs / history.length) * 100}%`, background: SIDE_COLOR.LONG }} />
                <div style={{ width: `${(shorts / history.length) * 100}%`, background: SIDE_COLOR.SHORT }} />
              </>
            )}
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[12px]">
            <span style={{ color: SIDE_COLOR.LONG }}>{longs} Long</span>
            {history[0] && <span className="text-muted">Serie: {streak}× {history[0].side}</span>}
            <span style={{ color: SIDE_COLOR.SHORT }}>{shorts} Short</span>
          </div>
          <div className="lbl mt-5">Letzte Drops</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {history.slice(0, 24).map((h, i) => (
              <span key={i} title={`${new Date(h.at).toLocaleString('de-DE')} · ${TIER[h.tier].label}`} className="rounded-sm border px-1.5 py-0.5 font-mono text-[11px]" style={{ color: SIDE_COLOR[h.side], borderColor: TIER[h.tier].color + '88' }}>
                {h.side === 'LONG' ? '▲' : '▼'} {h.side}
              </span>
            ))}
            {!history.length && <span className="text-[12px] text-muted">Noch nichts geöffnet</span>}
          </div>
          {history.length > 0 && (
            <button className="mt-3 text-[11px] text-muted hover:text-neg" onClick={() => { if (confirm('Verlauf löschen?')) { localStorage.removeItem(HISTORY_KEY); setHistory([]); } }}>
              Verlauf löschen
            </button>
          )}
        </div>
      </div>

      {overlay && (
        <div className={`fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-black/95 backdrop-blur-sm ${phase === 'reveal' ? 'anim-screen-shake' : ''}`}>
          <button className="absolute right-5 top-5 rounded p-2 text-muted hover:text-fg" onClick={close} aria-label="Schließen">
            <X size={22} />
          </button>

          {phase === 'shaking' && <CaseBox shaking />}

          {(phase === 'spinning' || phase === 'landed') && (
            <div className="w-full">
              <div className="mb-6 text-center font-mono text-[12px] uppercase tracking-[0.4em] text-muted">{phase === 'landed' ? 'Gezogen' : 'Long oder Short …'}</div>
              <div ref={viewRef} className="relative mx-auto h-[190px] w-[min(1180px,96vw)] overflow-hidden rounded-md border border-line bg-[#050505]">
                <div ref={trackRef} data-reel className="absolute inset-y-0 left-0 flex items-center will-change-transform" style={{ gap: GAP, transform: 'translate3d(0,0,0)' }}>
                  {reel.map((it, i) => (
                    <ItemCard key={i} item={it} highlight={phase === 'landed' && i === WIN_INDEX} dim={phase === 'landed' && i !== WIN_INDEX} />
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-y-0 left-0 w-40 bg-gradient-to-r from-black to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-40 bg-gradient-to-l from-black to-transparent" />
                <div key={blip} className="pointer-events-none absolute inset-y-0 w-[3px] bg-[#f5b301]" style={{ left: 'calc(50% - 1.5px)', animation: 'marker-blip 120ms ease-out', boxShadow: '0 0 16px 3px #f5b301aa' }} />
                <div className="pointer-events-none absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[12px] border-x-transparent border-t-[#f5b301]" />
                <div className="pointer-events-none absolute bottom-0 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[10px] border-b-[12px] border-x-transparent border-b-[#f5b301]" />
              </div>
              {phase === 'spinning' && (
                <div className="mt-6 text-center">
                  <button className="text-[12px] text-muted hover:text-fg" onClick={() => (skipRef.current = true)}>Überspringen</button>
                </div>
              )}
            </div>
          )}

          {phase === 'reveal' && result && (
            <>
              <div className="anim-flash pointer-events-none absolute inset-0" style={{ background: rc }} />
              <div className="anim-rays pointer-events-none absolute left-1/2 top-1/2 h-[1400px] w-[1400px] opacity-25" style={{ background: `repeating-conic-gradient(${rc}55 0deg 8deg, transparent 8deg 22deg)`, maskImage: 'radial-gradient(circle, black 0%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 60%)' }} />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${rc}55 0%, transparent 65%)` }} />
              <Particles color={rc} seed={seed} />
              <div className="anim-reveal-pop relative flex flex-col items-center text-center">
                <div className="font-mono text-[12px] uppercase tracking-[0.5em]" style={{ color: tc }}>
                  {TIER[result.tier].drop}
                </div>
                <div className="mt-4" style={{ color: rc, filter: `drop-shadow(0 0 30px ${rc})` }}>
                  <SideIcon side={result.side} size={110} />
                </div>
                <div
                  className="mt-2 font-mono font-bold leading-none tracking-[0.08em]"
                  style={{ fontSize: 'clamp(84px, 16vw, 190px)', color: '#fff', textShadow: `0 0 30px ${rc}, 0 0 80px ${rc}, 0 6px 0 ${rc}` }}
                >
                  {result.side}
                </div>
                <div className="mt-5 text-[15px] text-muted">{result.side === 'LONG' ? 'Der Zufall sagt: kaufen.' : 'Der Zufall sagt: verkaufen.'}</div>
                <div className="mt-8 flex gap-3">
                  <button className="btn btn-primary px-6 py-2.5 font-mono uppercase tracking-[0.2em]" onClick={open}>Nochmal</button>
                  <button className="btn px-6 py-2.5" onClick={close}>Schließen</button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
