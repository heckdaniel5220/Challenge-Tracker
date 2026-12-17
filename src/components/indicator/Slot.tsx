import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { CandlestickChart, DollarSign, Flame, Gem, Rocket, TrendingDown, TrendingUp } from 'lucide-react';
import { FX, RevealOverlay, useSound } from './fx';
import { buildStrip, DEFAULT_ODDS, ODDS, spinSlot, type SlotOutcome, type Sym } from '../../lib/slot';
import { cryptoRandom } from '../../lib/caseRandom';

const CELL = 104;
const REEL_W = 138;
const HISTORY_KEY = 'pl-slot-history';
const ODDS_KEY = 'pl-slot-odds';
const BULBS = 22;

type Mark = 'L' | 'S' | '-';
interface Spin {
  r: Mark;
  at: string;
}
const loadHistory = (): Spin[] => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
};

const SYM_STYLE: Record<Sym, { color: string; label?: string }> = {
  LONG: { color: FX.long, label: 'LONG' },
  SHORT: { color: FX.short, label: 'SHORT' },
  candle: { color: '#d6d6d6' },
  dollar: { color: '#f5b301' },
  rocket: { color: '#4b8bff' },
  flame: { color: '#ff8a3d' },
  gem: { color: '#b45cff' }
};

function SymIcon({ s, size }: { s: Sym; size: number }) {
  const p = { size, strokeWidth: 2.2 };
  switch (s) {
    case 'LONG':
      return <TrendingUp {...p} />;
    case 'SHORT':
      return <TrendingDown {...p} />;
    case 'candle':
      return <CandlestickChart {...p} />;
    case 'dollar':
      return <DollarSign {...p} />;
    case 'rocket':
      return <Rocket {...p} />;
    case 'flame':
      return <Flame {...p} />;
    default:
      return <Gem {...p} />;
  }
}

function Cell({ s }: { s: Sym }) {
  const st = SYM_STYLE[s];
  return (
    <div className="flex shrink-0 flex-col items-center justify-center" style={{ height: CELL, color: st.color }}>
      <div style={{ filter: `drop-shadow(0 0 10px ${st.color}88)` }}>
        <SymIcon s={s} size={st.label ? 46 : 50} />
      </div>
      {st.label && <div className="mt-0.5 font-mono text-[13px] font-bold tracking-[0.15em]">{st.label}</div>}
    </div>
  );
}

const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const randomSym = (): Sym => (['LONG', 'SHORT', 'candle', 'dollar', 'rocket', 'flame', 'gem'] as Sym[])[Math.floor(cryptoRandom() * 7)];

type Phase = 'idle' | 'spinning' | 'result' | 'reveal';

export function Slot({ soundOn }: { soundOn: boolean }) {
  const sound = useSound(soundOn);
  const [odds, setOdds] = useState<number>(() => Number(localStorage.getItem(ODDS_KEY)) || DEFAULT_ODDS);
  const [history, setHistory] = useState<Spin[]>(loadHistory);
  const [phase, setPhase] = useState<Phase>('idle');
  const [outcome, setOutcome] = useState<SlotOutcome | null>(null);
  const [strips, setStrips] = useState<Sym[][]>(() => [0, 1, 2].map(() => [randomSym(), randomSym(), randomSym()]));
  const [stopped, setStopped] = useState<boolean[]>([true, true, true]);
  const [anticipate, setAnticipate] = useState(false);
  const [lever, setLever] = useState(0); // 0..1 pulled
  const [leverAnim, setLeverAnim] = useState(true);
  const [seed, setSeed] = useState(0);
  const tracks = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const rafRef = useRef(0);
  const timers = useRef<number[]>([]);
  const skipRef = useRef(false);
  const dragRef = useRef<{ y: number; moved: boolean } | null>(null);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clearAll = () => {
    cancelAnimationFrame(rafRef.current);
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearAll, []);

  // position strips: spinning starts at the top (previous symbols), otherwise the last 3 are visible
  useLayoutEffect(() => {
    tracks.forEach((t, i) => {
      if (!t.current) return;
      const len = strips[i].length;
      t.current.style.transform = `translate3d(0, ${phase === 'spinning' ? 0 : -(len - 3) * CELL}px, 0)`;
      t.current.style.filter = '';
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strips, phase === 'spinning']);

  const visible = (strip: Sym[]): [Sym, Sym, Sym] => [strip[strip.length - 3], strip[strip.length - 2], strip[strip.length - 1]];

  const spin = () => {
    if (phase === 'spinning') return;
    clearAll();
    const o = spinSlot(odds);
    const lengths = [30, 40, o.nearMiss ? 66 : 50];
    const durs = [1700, 2400, o.nearMiss ? 4600 : 3100];
    const next = [0, 1, 2].map((i) => buildStrip(visible(strips[i]), o.reels[i], lengths[i]));
    setOutcome(o);
    setStrips(next);
    setStopped([false, false, false]);
    setAnticipate(false);
    setPhase('spinning');
    skipRef.current = false;
    sound.whoosh();

    const t0 = performance.now() + 60;
    const lastIdx = [1, 1, 1];
    let lastTick = 0;
    const done = [false, false, false];
    const frame = (now: number) => {
      let all = true;
      for (let i = 0; i < 3; i++) {
        const tr = tracks[i].current;
        if (!tr || done[i]) continue;
        const u = skipRef.current ? 1 : Math.max(0, Math.min(1, (now - t0) / durs[i]));
        const end = lengths[i] - 2;
        const p = 1 + (end - 1) * easeOutQuart(u);
        const v = (end - 1) * 4 * Math.pow(1 - u, 3) / durs[i] * 1000; // cells per second
        tr.style.transform = `translate3d(0, ${-(p - 1) * CELL}px, 0)`;
        tr.style.filter = v > 6 ? `blur(${Math.min(3.5, v / 14)}px)` : '';
        const idx = Math.floor(p + 0.5);
        if (idx !== lastIdx[i] && now - lastTick > 45) {
          sound.click(0.025);
          lastTick = now;
        }
        lastIdx[i] = idx;
        if (u >= 1) {
          done[i] = true;
          tr.style.filter = '';
          tr.parentElement?.animate(
            [{ transform: 'translateY(14px)' }, { transform: 'translateY(-6px)', offset: 0.45 }, { transform: 'translateY(2px)', offset: 0.75 }, { transform: 'translateY(0)' }],
            { duration: 350, easing: 'ease-out' }
          );
          sound.thunk();
          setStopped((s) => s.map((x, k) => (k === i ? true : x)));
          if (i === 1 && o.nearMiss && !skipRef.current) {
            setAnticipate(true);
            sound.anticipation();
          }
        } else all = false;
      }
      if (!all) rafRef.current = requestAnimationFrame(frame);
      else finish(o);
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  const finish = (o: SlotOutcome) => {
    setAnticipate(false);
    const mark: Mark = o.hit ? (o.side === 'LONG' ? 'L' : 'S') : '-';
    setHistory((h) => {
      const n = [{ r: mark, at: new Date().toISOString() }, ...h].slice(0, 500);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(n));
      return n;
    });
    setPhase('result');
    if (o.hit) {
      sound.win(false);
      sound.coins();
      later(() => {
        setSeed((s) => s + 1);
        setPhase('reveal');
      }, 1100);
    } else if (o.nearMiss) sound.sad();
  };

  // ----- lever -----
  const pull = () => {
    if (phase === 'spinning') return;
    sound.lever();
    setLeverAnim(true);
    setLever(1);
    later(() => {
      setLever(0);
      spin();
    }, 260);
  };
  const onDown = (e: RPointerEvent) => {
    if (phase === 'spinning') return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { y: e.clientY, moved: false };
    setLeverAnim(false);
  };
  const onMove = (e: RPointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 4) d.moved = true;
    setLever(Math.max(0, Math.min(1, dy / 170)));
  };
  const onUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setLeverAnim(true);
    if (!d) return;
    if (!d.moved || lever > 0.55) {
      if (d.moved) {
        sound.lever();
        setLever(0);
        spin();
      } else pull();
    } else setLever(0);
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (phase === 'reveal') {
        if (e.key === 'Escape') setPhase('idle');
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if ((e.target as HTMLElement)?.tagName === 'SELECT') return;
        e.preventDefault();
        if (phase === 'spinning') skipRef.current = true;
        else pull();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const total = history.length;
  const hits = history.filter((h) => h.r !== '-');
  const longs = hits.filter((h) => h.r === 'L').length;
  const dry = history.findIndex((h) => h.r !== '-');
  const sinceLast = dry === -1 ? total : dry;
  const spinning = phase === 'spinning';
  const won = phase !== 'spinning' && outcome?.hit;
  const winColor = outcome?.side === 'SHORT' ? FX.short : FX.long;

  let message = 'Hebel ziehen (oder Leertaste)';
  if (spinning) message = anticipate ? 'Noch eine …' : 'Läuft …';
  else if (outcome && phase !== 'idle') message = outcome.hit ? `${outcome.side}-Einstieg!` : outcome.nearMiss ? 'Knapp vorbei – kein Einstieg' : 'Kein Einstieg – abwarten';

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="card relative overflow-hidden px-4 py-8 xl:col-span-2">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(55% 60% at 50% 40%, #3a2a0a40 0%, transparent 70%)' }} />
        <div className="relative mx-auto flex w-fit items-center gap-0">
          {/* cabinet */}
          <div className="relative rounded-[22px] border-2 border-[#7a5f28] p-4 shadow-[0_30px_60px_rgba(0,0,0,.9),inset_0_0_40px_rgba(0,0,0,.8)]" style={{ background: 'linear-gradient(180deg, #1c1408 0%, #0b0b0b 30%, #0b0b0b 70%, #1c1408 100%)' }}>
            {/* marquee */}
            <div className="relative mb-4 overflow-hidden rounded-xl border border-[#7a5f28] px-6 py-3 text-center" style={{ background: 'linear-gradient(180deg, #2a1e0a, #120d04)' }}>
              <div className="absolute inset-x-2 top-1 flex justify-between">
                {Array.from({ length: BULBS }, (_, i) => (
                  <span key={i} className="anim-bulb h-1.5 w-1.5 rounded-full" style={{ background: i % 2 ? '#f5b301' : '#fff3c4', boxShadow: '0 0 6px #f5b301', ['--bulb-dur' as string]: spinning || won ? '0.45s' : '2.4s', animationDelay: `${(i / BULBS) * (spinning || won ? -0.45 : -2.4)}s` }} />
                ))}
              </div>
              <div className="font-mono text-[28px] font-bold tracking-[0.3em]" style={{ color: '#f5d77a', textShadow: '0 0 14px #f5b301aa, 0 2px 0 #7a5f28' }}>
                TRADE-O-MAT
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.35em] text-[#b8a067]">3 gleiche = Einstieg</div>
              <div className="absolute inset-x-2 bottom-1 flex justify-between">
                {Array.from({ length: BULBS }, (_, i) => (
                  <span key={i} className="anim-bulb h-1.5 w-1.5 rounded-full" style={{ background: i % 2 ? '#fff3c4' : '#f5b301', boxShadow: '0 0 6px #f5b301', ['--bulb-dur' as string]: spinning || won ? '0.45s' : '2.4s', animationDelay: `${-((i + 5) / BULBS) * (spinning || won ? 0.45 : 2.4)}s` }} />
                ))}
              </div>
            </div>

            {/* reels window */}
            <div className="relative flex gap-2 rounded-lg border-2 border-[#c9a85a] bg-[#050505] p-2" style={{ boxShadow: won ? `0 0 40px ${winColor}88, inset 0 0 30px ${winColor}44` : 'inset 0 0 30px #000' }}>
              {[0, 1, 2].map((i) => {
                const isAnt = anticipate && i === 2 && !stopped[2];
                return (
                  <div
                    key={i}
                    className="relative overflow-hidden rounded-md"
                    style={{ width: REEL_W, height: CELL * 3, background: 'linear-gradient(90deg, #cfcfcf 0%, #f4f4f4 18%, #ffffff 50%, #f4f4f4 82%, #cfcfcf 100%)', boxShadow: isAnt ? '0 0 30px 6px #f5b301' : undefined, transition: 'box-shadow .3s' }}
                  >
                    <div className="absolute inset-0" style={{ background: '#0d0d0d' }} />
                    <div>
                      <div ref={tracks[i]} className="will-change-transform">
                        {strips[i].map((s, k) => (
                          <Cell key={k} s={s} />
                        ))}
                      </div>
                    </div>
                    {/* cylinder shading */}
                    <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.92) 0%, rgba(0,0,0,.35) 22%, transparent 40%, transparent 60%, rgba(0,0,0,.35) 78%, rgba(0,0,0,.92) 100%)' }} />
                    {won && <div className="anim-win-pulse pointer-events-none absolute inset-x-1 rounded" style={{ top: CELL + 4, height: CELL - 8, ['--glow' as string]: `${winColor}aa`, border: `2px solid ${winColor}` }} />}
                  </div>
                );
              })}
              {/* payline */}
              <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2" style={{ background: won ? winColor : '#ff3b3b', boxShadow: `0 0 10px ${won ? winColor : '#ff3b3b'}`, opacity: 0.85 }} />
              <div className="pointer-events-none absolute -left-[11px] top-1/2 h-0 w-0 -translate-y-1/2 border-y-[9px] border-l-[11px] border-y-transparent border-l-[#c9a85a]" />
              <div className="pointer-events-none absolute -right-[11px] top-1/2 h-0 w-0 -translate-y-1/2 border-y-[9px] border-r-[11px] border-y-transparent border-r-[#c9a85a]" />
            </div>

            {/* LCD */}
            <div className="mt-4 grid grid-cols-3 gap-2 font-mono">
              {[
                ['Spins', total],
                ['Einstiege', hits.length],
                ['Seit letztem', sinceLast]
              ].map(([k, v]) => (
                <div key={k} className="rounded border border-[#3a2e14] bg-[#0a0700] px-3 py-1.5 text-center">
                  <div className="text-[9px] uppercase tracking-[0.25em] text-[#8a7340]">{k}</div>
                  <div className="text-[20px] font-semibold text-[#ffb020]" style={{ textShadow: '0 0 8px #ff9a00aa' }}>
                    {String(v).padStart(3, '0')}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 h-6 text-center font-mono text-[13px] uppercase tracking-[0.25em]" style={{ color: won ? winColor : outcome?.nearMiss && phase === 'result' ? '#f5b301' : 'rgb(var(--muted))' }}>
              {message}
            </div>
          </div>

          {/* lever */}
          <div className="relative -ml-1 flex h-[330px] w-[70px] flex-col items-center justify-end">
            <div className="absolute bottom-[96px] left-0 h-[70px] w-[26px] rounded-r-lg border-2 border-l-0 border-[#7a5f28]" style={{ background: 'linear-gradient(90deg, #2a1e0a, #6b5426)' }} />
            <div className="absolute bottom-[110px] left-[22px] h-[42px] w-[42px] rounded-full border-2 border-[#7a5f28]" style={{ background: 'radial-gradient(circle at 35% 35%, #8a7340, #2a1e0a)' }} />
            <div
              className="absolute bottom-[131px] left-[38px] origin-bottom"
              style={{ transform: `perspective(600px) rotateX(${-lever * 155}deg)`, transition: leverAnim ? (lever ? 'transform .26s cubic-bezier(.5,0,1,1)' : 'transform .7s cubic-bezier(.25,1.7,.45,1)') : 'none' }}
            >
              <div className="mx-auto h-[150px] w-[10px] rounded-full" style={{ background: 'linear-gradient(90deg, #6a6a6a, #f0f0f0 45%, #8a8a8a)' }} />
              <button
                aria-label="Hebel ziehen"
                className="absolute -left-[18px] -top-[38px] h-[46px] w-[46px] cursor-grab touch-none rounded-full active:cursor-grabbing disabled:cursor-not-allowed"
                style={{ background: 'radial-gradient(circle at 35% 30%, #ff9a9a 0%, #e01b1b 40%, #6a0000 100%)', boxShadow: '0 6px 14px rgba(0,0,0,.6), 0 0 18px #ff2a2a55' }}
                disabled={spinning}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
              />
            </div>
          </div>
        </div>

        <div className="relative mt-6 text-center">
          <button className="btn btn-primary px-10 py-3 font-mono text-[15px] uppercase tracking-[0.25em] disabled:opacity-40" onClick={pull} disabled={spinning}>
            Hebel ziehen
          </button>
          <div className="mt-2 font-mono text-[11px] uppercase tracking-wider text-muted">{spinning ? 'Leertaste stoppt sofort' : 'Kugel am Hebel nach unten ziehen oder klicken'}</div>
        </div>
      </div>

      <div className="card p-5">
        <div className="lbl">Gewinnplan</div>
        <div className="mt-3 space-y-2">
          {(['LONG', 'SHORT'] as const).map((s) => (
            <div key={s} className="flex items-center justify-between rounded border border-line px-3 py-2">
              <span className="flex items-center gap-1.5" style={{ color: SYM_STYLE[s].color }}>
                {[0, 1, 2].map((k) => (
                  <SymIcon key={k} s={s} size={18} />
                ))}
              </span>
              <span className="font-mono text-[13px] font-semibold" style={{ color: SYM_STYLE[s].color }}>
                {s}-Einstieg
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between rounded border border-line px-3 py-2 text-muted">
            <span className="text-[12px]">alles andere</span>
            <span className="font-mono text-[13px]">kein Einstieg</span>
          </div>
        </div>

        <div className="lbl mt-5">Einstiegs-Chance pro Spin</div>
        <div className="mt-2 flex gap-1">
          {ODDS.map((n) => (
            <button
              key={n}
              className={`flex-1 rounded border px-2 py-1.5 font-mono text-[12px] ${odds === n ? 'border-fg bg-panel2 text-fg' : 'border-line text-muted hover:text-fg'}`}
              onClick={() => {
                setOdds(n);
                localStorage.setItem(ODDS_KEY, String(n));
              }}
              disabled={spinning}
            >
              1:{n}
            </button>
          ))}
        </div>
        <div className="mt-1.5 text-[11.5px] text-muted">
          {((1 / odds) * 100).toFixed(1).replace('.', ',')} % Einstieg pro Spin, dann 50/50 Long/Short. Kommt im Schnitt alle {odds} Spins.
        </div>

        <div className="lbl mt-5">Statistik</div>
        <div className="mt-1 grid grid-cols-3 gap-2 font-mono text-[12px]">
          <div><div className="text-muted">Trefferquote</div><div className="text-[15px]">{total ? ((hits.length / total) * 100).toFixed(1).replace('.', ',') : '0'} %</div></div>
          <div><div className="text-muted">Long</div><div className="text-[15px]" style={{ color: FX.long }}>{longs}</div></div>
          <div><div className="text-muted">Short</div><div className="text-[15px]" style={{ color: FX.short }}>{hits.length - longs}</div></div>
        </div>

        <div className="lbl mt-5">Letzte Spins</div>
        <div className="mt-2 flex flex-wrap gap-1">
          {history.slice(0, 60).map((h, i) => (
            <span
              key={i}
              title={`${new Date(h.at).toLocaleString('de-DE')} · ${h.r === 'L' ? 'LONG' : h.r === 'S' ? 'SHORT' : 'kein Einstieg'}`}
              className="flex h-5 w-5 items-center justify-center rounded-sm font-mono text-[10px] font-bold"
              style={h.r === '-' ? { background: '#1a1a1a', color: '#555' } : { background: h.r === 'L' ? FX.long : FX.short, color: '#000' }}
            >
              {h.r === '-' ? '·' : h.r}
            </span>
          ))}
          {!total && <span className="text-[12px] text-muted">Noch nicht gespielt</span>}
        </div>
        {total > 0 && (
          <button className="mt-3 text-[11px] text-muted hover:text-neg" onClick={() => { if (confirm('Verlauf löschen?')) { localStorage.removeItem(HISTORY_KEY); setHistory([]); } }}>
            Verlauf löschen
          </button>
        )}
      </div>

      {phase === 'reveal' && outcome?.hit && outcome.side && (
        <RevealOverlay
          color={winColor}
          seed={seed}
          icon={<SymIcon s={outcome.side} size={104} />}
          kicker={
            <span className="flex items-center gap-2" style={{ color: winColor }}>
              <SymIcon s={outcome.side} size={20} />
              <SymIcon s={outcome.side} size={20} />
              <SymIcon s={outcome.side} size={20} />
              <span className="ml-2 text-muted">Jackpot</span>
            </span>
          }
          title={outcome.side}
          line={outcome.side === 'LONG' ? 'Drei Mal Long. Der Automat sagt: kaufen.' : 'Drei Mal Short. Der Automat sagt: verkaufen.'}
          onAgain={() => {
            setPhase('idle');
            later(pull, 80);
          }}
          onClose={() => setPhase('idle')}
        />
      )}
    </div>
  );
}
