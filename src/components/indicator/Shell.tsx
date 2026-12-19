import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { HelpCircle, TrendingDown, TrendingUp } from 'lucide-react';
import { FX, useSound } from './fx';
import { cryptoRandom, pickSide } from '../../lib/caseRandom';
import { cryptoInt } from '../../lib/roulette';

type Answer = 'LONG' | 'SHORT' | 'NONE';
const HISTORY_KEY = 'pl-shell-history';
const LINES: Record<Answer, string[]> = {
  LONG: ['Long.', 'Kaufen.', 'Ja. Long.', 'Hoch.', 'Geh long.'],
  SHORT: ['Short.', 'Verkaufen.', 'Nein. Short.', 'Runter.', 'Geh short.'],
  NONE: ['Frag später nochmal.', 'Gar nichts.', 'Heute nicht.']
};
const COLOR: Record<Answer, string> = { LONG: FX.long, SHORT: FX.short, NONE: '#9fb7d9' };

interface Entry {
  q: string;
  a: Answer;
  text: string;
  at: string;
}
const loadHistory = (): Entry[] => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
};
const pickOne = <T,>(a: T[]) => a[Math.floor(cryptoRandom() * a.length)];

/** 1 in 20: no answer; otherwise LONG/SHORT 50/50 (Web Crypto). */
const decide = (): Answer => (cryptoInt(20) === 0 ? 'NONE' : pickSide());

// stage geometry
const STAGE_W = 640;
const STAGE_H = 400;
const SHELL = { x: 120, y: 110 };
const ANCHOR = { x: SHELL.x + 214, y: SHELL.y + 52 };
const RING_HOME = { x: ANCHOR.x + 128, y: ANCHOR.y + 16 };
const PULL_MIN = 90;

type Phase = 'idle' | 'pulling' | 'retracting' | 'thinking' | 'speaking' | 'done';

function speak(text: string, on: boolean) {
  if (!on || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.pitch = 0.3;
    u.rate = 0.75;
    const v = window.speechSynthesis.getVoices().find((x) => x.lang.startsWith('de'));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch {
    /* no speech, no problem */
  }
}

function ShellArt({ glow }: { glow: string | null }) {
  return (
    <svg width="380" height="270" viewBox="0 0 380 270" className="overflow-visible">
      <defs>
        <linearGradient id="sh-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e6d6f5" />
          <stop offset="0.55" stopColor="#b79ad8" />
          <stop offset="1" stopColor="#7d5fa8" />
        </linearGradient>
        <radialGradient id="sh-lip" cx="0.4" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#7a2a55" />
          <stop offset="0.45" stopColor="#e8779f" />
          <stop offset="1" stopColor="#ffd0e0" />
        </radialGradient>
        <linearGradient id="sh-spire" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8c6bb8" />
          <stop offset="1" stopColor="#cdb5ea" />
        </linearGradient>
      </defs>
      {glow && <ellipse cx="190" cy="150" rx="190" ry="120" fill={glow} opacity="0.35" style={{ filter: 'blur(30px)' }} />}
      {/* shadow */}
      <ellipse cx="190" cy="252" rx="150" ry="14" fill="#000" opacity="0.35" />
      {/* spire */}
      <path d="M70 112 L4 136 L70 172 Z" fill="url(#sh-spire)" stroke="#5a3f80" strokeWidth="2" strokeLinejoin="round" />
      <path d="M50 120 L56 164 M32 127 L36 157 M18 132 L20 141" stroke="#6b4f94" strokeWidth="2" />
      {/* spikes */}
      {[100, 140, 180, 220, 258].map((x, i) => (
        <path key={x} d={`M${x - 14} ${66 - i * 2 + (i > 2 ? i * 4 : 0)} L${x} ${30 + (i === 2 ? -6 : 0)} L${x + 14} ${64 - i * 2 + (i > 2 ? i * 4 : 0)} Z`} fill="#d3bcef" stroke="#5a3f80" strokeWidth="2" strokeLinejoin="round" />
      ))}
      {/* body */}
      <path d="M62 150 C58 90 130 52 210 58 C285 64 342 104 340 156 C338 210 280 240 200 240 C126 240 66 212 62 150 Z" fill="url(#sh-body)" stroke="#5a3f80" strokeWidth="2.5" />
      {/* spiral ridges */}
      <path d="M80 120 C120 150 180 160 250 150 M78 160 C130 190 190 200 260 190 M95 200 C140 222 190 228 240 222" stroke="#8b6db5" strokeWidth="2.5" fill="none" opacity="0.8" />
      <path d="M120 80 C150 100 160 130 150 160 M170 66 C200 90 205 130 198 170" stroke="#f3e8ff" strokeWidth="2" fill="none" opacity="0.45" />
      {/* aperture */}
      <path d="M262 84 C338 78 378 140 350 200 C330 240 272 236 256 200 C276 176 280 120 262 84 Z" fill="url(#sh-lip)" stroke="#5a3f80" strokeWidth="2.5" />
      <path d="M282 112 C318 120 330 160 312 196" stroke="#5a1e3e" strokeWidth="3" fill="none" opacity="0.5" />
      {/* string hole */}
      <circle cx="214" cy="52" r="6" fill="#3a2650" stroke="#5a3f80" strokeWidth="2" />
      {/* sparkles */}
      <path d="M118 104 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z M232 210 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z" fill="#fff" opacity="0.85" />
    </svg>
  );
}

export function Shell({ soundOn }: { soundOn: boolean }) {
  const sound = useSound(soundOn);
  const [phase, setPhase] = useState<Phase>('idle');
  const [ring, setRing] = useState(RING_HOME);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<Entry | null>(null);
  const [typed, setTyped] = useState('');
  const [wobble, setWobble] = useState(0);
  const [history, setHistory] = useState<Entry[]>(loadHistory);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const rafRef = useRef(0);
  const timers = useRef<number[]>([]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clearAll = () => {
    cancelAnimationFrame(rafRef.current);
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => () => {
    clearAll();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const bubbles = useMemo(() => Array.from({ length: 18 }, () => ({ left: cryptoRandom() * 100, size: 4 + cryptoRandom() * 12, dur: 5 + cryptoRandom() * 7, delay: -cryptoRandom() * 12, sway: (cryptoRandom() - 0.5) * 40 })), []);

  /** the string zips back into the shell, then the shell answers */
  const release = (from: { x: number; y: number }) => {
    clearAll();
    const a = decide();
    const text = pickOne(LINES[a]);
    const entry: Entry = { q: question.trim(), a, text, at: new Date().toISOString() };
    setAnswer(entry);
    setTyped('');
    setPhase('retracting');
    sound.whoosh();
    const t0 = performance.now();
    const dur = 520;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - u, 3);
      // wobbly zip-back with a small overshoot
      const k = e + Math.sin(u * Math.PI * 3) * (1 - u) * 0.08;
      setRing({ x: from.x + (RING_HOME.x - from.x) * k, y: from.y + (RING_HOME.y - from.y) * k });
      if (u < 1) {
        if (Math.floor(now / 40) !== Math.floor((now - 16) / 40)) sound.click(0.03);
        rafRef.current = requestAnimationFrame(step);
      } else {
        setRing(RING_HOME);
        setWobble((w) => w + 1);
        sound.thunk();
        setPhase('thinking');
        sound.anticipation();
        later(() => {
          setPhase('speaking');
          speak(text, soundOn);
          [...text].forEach((_, i) => later(() => setTyped(text.slice(0, i + 1)), 140 + i * 85));
          later(() => {
            setPhase('done');
            if (a === 'NONE') sound.sad();
            else sound.win(false);
            setHistory((h) => {
              const n = [entry, ...h].slice(0, 200);
              localStorage.setItem(HISTORY_KEY, JSON.stringify(n));
              return n;
            });
          }, 260 + text.length * 85);
        }, 1300);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const ask = () => {
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'done') return;
    phaseRef.current = 'retracting';
    // a quick automatic pull for button/keyboard
    const pulled = { x: RING_HOME.x + 150, y: RING_HOME.y + 70 };
    setRing(pulled);
    sound.lever();
    later(() => release(pulled), 220);
  };

  // ----- drag the ring -----
  const local = (e: RPointerEvent) => {
    const s = stageRef.current!.getBoundingClientRect();
    return { x: e.clientX - s.left, y: e.clientY - s.top };
  };
  const onDown = (e: RPointerEvent) => {
    if (phase !== 'idle' && phase !== 'done') return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging.current = true;
    setPhase('pulling');
  };
  const onMove = (e: RPointerEvent) => {
    if (!dragging.current) return;
    const p = local(e);
    // the string has a max length
    const dx = p.x - ANCHOR.x;
    const dy = p.y - ANCHOR.y;
    const d = Math.hypot(dx, dy);
    const max = 260;
    setRing(d > max ? { x: ANCHOR.x + (dx / d) * max, y: ANCHOR.y + (dy / d) * max } : p);
  };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    const d = Math.hypot(ring.x - RING_HOME.x, ring.y - RING_HOME.y);
    if (d >= PULL_MIN) release(ring);
    else {
      setRing(RING_HOME);
      setPhase(answer ? 'done' : 'idle');
    }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') {
        if (e.key === 'Enter') ask();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        ask();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const busy = phase === 'retracting' || phase === 'thinking' || phase === 'speaking';
  const tension = Math.min(1, Math.hypot(ring.x - RING_HOME.x, ring.y - RING_HOME.y) / PULL_MIN);
  const ac = answer ? COLOR[answer.a] : '#fff';
  const counts = { LONG: 0, SHORT: 0, NONE: 0 } as Record<Answer, number>;
  history.forEach((h) => counts[h.a]++);
  // string sag: control point below the straight line when slack
  const midX = (ANCHOR.x + ring.x) / 2;
  const midY = (ANCHOR.y + ring.y) / 2 + (1 - tension) * 26;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="card relative overflow-hidden xl:col-span-2">
        {/* underwater */}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #0d4f7a 0%, #0a3557 45%, #061b2e 100%)' }} />
        <div className="anim-caustics pointer-events-none absolute -inset-x-20 top-0 h-full opacity-20" style={{ background: 'repeating-linear-gradient(90deg, transparent 0 60px, #9fe3ff 60px 90px, transparent 90px 170px)', maskImage: 'linear-gradient(180deg, black, transparent 70%)', WebkitMaskImage: 'linear-gradient(180deg, black, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28" style={{ background: 'radial-gradient(120% 100% at 50% 100%, #c9a86a 0%, #8a6d3c 45%, transparent 75%)' }} />
        {bubbles.map((b, i) => (
          <span key={i} className="anim-bubble pointer-events-none absolute bottom-0 rounded-full border border-white/50 bg-white/10" style={{ left: `${b.left}%`, width: b.size, height: b.size, ['--dur' as string]: `${b.dur}s`, ['--sway' as string]: `${b.sway}px`, animationDelay: `${b.delay}s` }} />
        ))}

        <div className="relative px-4 pt-4">
          <label className="mx-auto block max-w-[560px]">
            <span className="lbl !text-[#9fd0ee]">Deine Frage an die Muschel (optional)</span>
            <input
              className="inp w-full !border-[#2a6a96] !bg-[#06243a]/80 text-[14px]"
              placeholder="z. B. Soll ich NQ heute long gehen?"
              value={question}
              maxLength={120}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={busy}
            />
          </label>
        </div>

        <div className="relative overflow-x-auto">
          <div ref={stageRef} className="relative mx-auto select-none" style={{ width: STAGE_W, height: STAGE_H }}>
            <div className="absolute" style={{ left: SHELL.x, top: SHELL.y }}>
              <div key={wobble} className={wobble ? 'anim-shell-wobble' : ''} style={{ transformOrigin: '190px 240px' }}>
                <div className={phase === 'thinking' ? 'anim-fidget' : ''}>
                  <ShellArt glow={phase === 'thinking' ? '#c7a6ff' : phase === 'speaking' || phase === 'done' ? ac : null} />
                </div>
              </div>
            </div>

            {/* string */}
            <svg className="pointer-events-none absolute inset-0" width={STAGE_W} height={STAGE_H}>
              <path d={`M${ANCHOR.x} ${ANCHOR.y} Q${midX} ${midY} ${ring.x} ${ring.y}`} stroke={tension >= 1 && phase === 'pulling' ? '#ffe08a' : '#f1ead8'} strokeWidth="3" fill="none" strokeLinecap="round" />
            </svg>
            {/* ring */}
            <div
              role="button"
              aria-label="An der Schnur ziehen"
              tabIndex={0}
              className={`absolute z-10 touch-none rounded-full ${busy ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'}`}
              style={{ left: ring.x - 17, top: ring.y - 17, width: 34, height: 34, border: '6px solid #f1ead8', boxShadow: '0 4px 10px rgba(0,0,0,.5), inset 0 0 0 1px #b9ad90' }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
            {phase === 'idle' && !answer && (
              <div className="pointer-events-none absolute font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#9fd0ee]" style={{ left: RING_HOME.x + 26, top: RING_HOME.y - 8 }}>
                ← am Ring ziehen
              </div>
            )}
            {phase === 'pulling' && (
              <div className="pointer-events-none absolute font-mono text-[11px] uppercase tracking-[0.2em]" style={{ left: ring.x + 22, top: ring.y - 8, color: tension >= 1 ? '#ffe08a' : '#9fd0ee' }}>
                {tension >= 1 ? 'loslassen!' : 'weiter …'}
              </div>
            )}

            {/* answer */}
            <div className="absolute inset-x-0 top-6 flex justify-center">
              {(phase === 'thinking' || phase === 'speaking' || phase === 'done') && (
                <div className="anim-mumble rounded-2xl border-2 border-[#1b1b1b] bg-[#f4f1ea] px-5 py-3 text-center font-mono text-[#151515] shadow-[0_10px_30px_rgba(0,0,0,.5)]">
                  {phase === 'thinking' ? (
                    <span className="text-[22px] font-semibold tracking-[0.3em] text-[#6b5a8a]">…</span>
                  ) : (
                    <span className="text-[30px] font-bold" style={{ color: answer?.a === 'NONE' ? '#3c4a5e' : ac }}>
                      {typed}
                      {phase === 'speaking' && <span className="anim-bulb">▍</span>}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-[#1d4a6b] bg-[#04121f]/70 px-4 py-4 text-center backdrop-blur-sm">
          {phase === 'done' && answer && (
            <div className="mb-3 flex items-center justify-center gap-2 font-mono text-[13px] uppercase tracking-[0.25em]" style={{ color: ac }}>
              {answer.a === 'LONG' ? <TrendingUp size={18} /> : answer.a === 'SHORT' ? <TrendingDown size={18} /> : <HelpCircle size={18} />}
              {answer.a === 'NONE' ? 'Keine Antwort – nochmal ziehen' : `Die Muschel hat gesprochen: ${answer.a}`}
            </div>
          )}
          <button className="btn btn-primary px-10 py-3 font-mono text-[15px] uppercase tracking-[0.25em] disabled:opacity-40" onClick={ask} disabled={busy}>
            {answer ? 'Nochmal fragen' : 'Muschel fragen'}
          </button>
          <div className="mt-2 font-mono text-[11px] uppercase tracking-wider text-[#7fa9c6]">Ring an der Schnur wegziehen und loslassen, Button oder Enter</div>
        </div>
      </div>

      <div className="card p-5">
        <div className="lbl">Die Muschel</div>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          An der Schnur ziehen, loslassen, die Muschel spricht. 47,5 % Long, 47,5 % Short, 5 % verweigert sie die Antwort. Zufall per Web Crypto. Mit Sound liest sie die Antwort per Sprachausgabe des Browsers vor.
        </p>

        <div className="lbl mt-5">Statistik ({history.length})</div>
        <div className="mt-1 grid grid-cols-3 gap-2 font-mono text-[12px]">
          <div><div className="text-muted">Long</div><div className="text-[15px]" style={{ color: FX.long }}>{counts.LONG}</div></div>
          <div><div className="text-muted">Short</div><div className="text-[15px]" style={{ color: FX.short }}>{counts.SHORT}</div></div>
          <div><div className="text-muted">Verweigert</div><div className="text-[15px]" style={{ color: COLOR.NONE }}>{counts.NONE}</div></div>
        </div>

        <div className="lbl mt-5">Letzte Antworten</div>
        <div className="mt-2 space-y-1.5">
          {history.slice(0, 10).map((h, i) => (
            <div key={i} className="rounded border border-line px-2.5 py-1.5 text-[12px]">
              <div className="flex items-center justify-between font-mono">
                <span className="font-semibold" style={{ color: COLOR[h.a] }}>„{h.text}“</span>
                <span className="text-muted">{new Date(h.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              {h.q && <div className="mt-0.5 truncate text-muted" title={h.q}>{h.q}</div>}
            </div>
          ))}
          {!history.length && <span className="text-[12px] text-muted">Noch nichts gefragt.</span>}
        </div>
        {history.length > 0 && (
          <button className="mt-3 text-[11px] text-muted hover:text-neg" onClick={() => { if (confirm('Verlauf löschen?')) { localStorage.removeItem(HISTORY_KEY); setHistory([]); } }}>
            Verlauf löschen
          </button>
        )}
      </div>
    </div>
  );
}
