import { useEffect, useRef, useState } from 'react';
import { applyTick, type Bar } from '../trend';
import { tradingDay } from '../calc/time';
import { connectMarketHub, mergeBars, ProjectXClient, type ProjectXConfig } from './projectx';
import { MarketSim } from './sim';
import { fetchAlpacaBars, fetchMt5, fetchYahoo, streamAlpaca, type FreeConfig } from './free';

export type FeedMode = 'off' | 'live' | 'free' | 'demo';
export type FeedStatus = 'aus' | 'verbinde' | 'verbunden' | 'verbinde neu' | 'getrennt' | 'fehler';

export interface SymbolFeed {
  symbol: string;
  contractId: string;
  contractName?: string;
  tickSize?: number;
  bars: Bar[];
  last: number;
  change: number;
  changePct: number;
  lastTick: number;
  /** data source label, e.g. "ProjectX", "Yahoo", "Alpaca IEX" */
  source: string;
  /** known data delay in minutes (0 = real-time) */
  delayMin: number;
  /** ETF stand-in instead of the future itself */
  proxyFor?: string;
}

function sessionChange(bars: Bar[]): { change: number; changePct: number } {
  if (!bars.length) return { change: 0, changePct: 0 };
  const day = tradingDay(bars[bars.length - 1].t);
  let i = bars.length - 1;
  while (i > 0 && tradingDay(bars[i - 1].t) === day) i--;
  const open = bars[i].o;
  const last = bars[bars.length - 1].c;
  return { change: last - open, changePct: open ? ((last - open) / open) * 100 : 0 };
}

export function useLiveMarket(cfg: ProjectXConfig | null, free: FreeConfig | null, mode: FeedMode) {
  const [feeds, setFeeds] = useState<SymbolFeed[]>([]);
  const [status, setStatus] = useState<FeedStatus>('aus');
  const [error, setError] = useState<string | null>(null);
  const data = useRef<Map<string, SymbolFeed>>(new Map());
  const dirty = useRef(false);
  const cfgKey = JSON.stringify([cfg, free]);

  useEffect(() => {
    data.current = new Map();
    setFeeds([]);
    setError(null);
    if (mode === 'off') {
      setStatus('aus');
      return;
    }
    let cancelled = false;
    const cleanups: (() => void | Promise<void>)[] = [];
    const symbols = (cfg?.symbols.length ? cfg.symbols : ['NQZ6', 'MNQZ6']).map((s) => s.trim().toUpperCase()).filter(Boolean);

    const tick = (contractId: string, price: number, ts: number, volume: number) => {
      const f = data.current.get(contractId);
      if (!f) return;
      f.bars = applyTick(f.bars, price, ts, volume);
      const sc = sessionChange(f.bars);
      f.last = price;
      f.change = sc.change;
      f.changePct = sc.changePct;
      f.lastTick = Date.now();
      dirty.current = true;
    };
    const addFeed = (symbol: string, contractId: string, bars: Bar[], extra: Partial<SymbolFeed> & { source: string; delayMin: number }) => {
      const last = bars[bars.length - 1]?.c ?? NaN;
      data.current.set(contractId, { symbol, contractId, bars, last, ...sessionChange(bars), lastTick: Date.now(), ...extra });
      dirty.current = true;
    };

    const flush = window.setInterval(() => {
      if (!dirty.current) return;
      dirty.current = false;
      setFeeds(Array.from(data.current.values()).map((f) => ({ ...f })));
    }, 1000);
    cleanups.push(() => window.clearInterval(flush));

    if (mode === 'demo') {
      const sim = new MarketSim(21480 + Math.round(Math.random() * 200));
      const hist = sim.history(1500);
      const basis = () => Math.round((Math.random() - 0.5) * 2) * 0.25;
      symbols.forEach((s, i) => addFeed(s, `DEMO.${s}`, hist.map((b) => ({ ...b, v: i ? b.v * 3 : b.v })), { contractName: s, source: 'Demo', delayMin: 0 }));
      setStatus('verbunden');
      const iv = window.setInterval(() => {
        const p = sim.step(1 / 150);
        symbols.forEach((s, i) => tick(`DEMO.${s}`, i ? p + basis() : p, Date.now(), 1 + Math.round(Math.random() * 5)));
      }, 400);
      cleanups.push(() => window.clearInterval(iv));
    } else if (mode === 'free' && free) {
      setStatus('verbinde');
      const errs = new Map<string, string>();
      const report = () => setError(errs.size ? Array.from(errs.values()).join(' · ') : null);
      const yahoo = free.proxyUrl.trim() ? free.yahooSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean) : [];
      const etf = free.alpacaKey.trim() && free.alpacaSecret.trim() ? free.etfSymbol.trim().toUpperCase() : '';
      const mt5 = free.mt5Enabled && free.proxyUrl.trim() && free.mt5Channel.length >= 16;
      if (!yahoo.length && !etf && !mt5) {
        setStatus('fehler');
        setError('Proxy-URL (für Yahoo) oder Alpaca-Key + Secret eintragen');
      }
      let anyOk = false;
      const ok = () => {
        if (!anyOk && !cancelled) setStatus('verbunden');
        anyOk = true;
      };
      // Yahoo futures: full reload of today's bars every 20 s (data ≈10 min delayed)
      const pollYahoo = async (first: boolean) => {
        for (const sym of yahoo) {
          try {
            const r = await fetchYahoo(free, sym, first ? '5d' : '1d');
            if (cancelled) return;
            const id = `YF.${sym}`;
            const f = data.current.get(id);
            if (!f) addFeed(sym.replace('=F', ''), id, r.bars.slice(-1500), { contractName: sym, source: 'Yahoo', delayMin: r.delayMin });
            else {
              f.bars = mergeBars(f.bars, r.bars);
              const sc = sessionChange(f.bars);
              f.last = f.bars[f.bars.length - 1]?.c ?? f.last;
              f.change = sc.change;
              f.changePct = sc.changePct;
              f.lastTick = Date.now();
              f.delayMin = r.delayMin;
              dirty.current = true;
            }
            errs.delete(sym);
            ok();
          } catch (e) {
            errs.set(sym, (e as Error).message);
          }
        }
        report();
      };
      if (yahoo.length) {
        void pollYahoo(true);
        const iv = window.setInterval(() => void pollYahoo(false), 20000);
        cleanups.push(() => window.clearInterval(iv));
      }
      if (mt5) {
        // MT5 bridge: EA pushes every ~3 s to the worker, we poll the tail every 3 s
        let mt5Id = '';
        const pollMt5 = async () => {
          const f = mt5Id ? data.current.get(mt5Id) : undefined;
          try {
            const snap = await fetchMt5(free, f ? f.bars[f.bars.length - 1].t - 60000 : 0);
            if (cancelled) return;
            if (!snap || !snap.bars.length) {
              errs.set('mt5', 'MT5: noch keine Daten – EA in MT5 gestartet und WebRequest-URL freigegeben?');
              report();
              return;
            }
            errs.delete('mt5');
            const price = snap.bid ?? snap.bars[snap.bars.length - 1].c;
            const tickTs = snap.ts || snap.updated;
            if (!f || f.symbol !== snap.symbol) {
              mt5Id = `MT5.${snap.symbol}`;
              addFeed(snap.symbol, mt5Id, snap.bars, { contractName: 'MT5 · CFD', source: 'MT5', delayMin: 0 });
              const nf = data.current.get(mt5Id)!;
              nf.lastTick = tickTs;
            } else {
              f.bars = mergeBars(f.bars, snap.bars);
              const sc = sessionChange(f.bars);
              f.last = price;
              f.change = sc.change;
              f.changePct = sc.changePct;
              f.lastTick = tickTs;
              dirty.current = true;
            }
            ok();
          } catch (e) {
            errs.set('mt5', (e as Error).message);
          }
          report();
        };
        void pollMt5();
        const iv = window.setInterval(() => void pollMt5(), 3000);
        cleanups.push(() => window.clearInterval(iv));
      }
      if (etf) {
        (async () => {
          const bars = await fetchAlpacaBars(free, etf, Date.now() - 7 * 86400_000);
          if (cancelled) return;
          const id = `ALP.${etf}`;
          addFeed(etf, id, bars.slice(-1500), { contractName: `${etf} (IEX)`, source: 'Alpaca IEX', delayMin: 0, proxyFor: 'NQ' });
          ok();
          const stop = streamAlpaca(
            free,
            etf,
            (price, ts, size) => tick(id, price, ts, size),
            (st, err) => {
              if (err) errs.set(etf, err);
              else errs.delete(etf);
              report();
              if (st !== 'verbunden') return;
              ok();
            }
          );
          cleanups.push(stop);
          const resync = window.setInterval(async () => {
            try {
              const fresh = await fetchAlpacaBars(free, etf, Date.now() - 15 * 60000);
              const f = data.current.get(id);
              if (f && fresh.length) {
                f.bars = mergeBars(f.bars, fresh);
                dirty.current = true;
              }
            } catch {
              /* next round */
            }
          }, 60000);
          cleanups.push(() => window.clearInterval(resync));
        })().catch((e: Error) => {
          errs.set(etf, e.message);
          report();
          if (!yahoo.length && !cancelled) setStatus('fehler');
        });
      }
    } else if (mode === 'live' && cfg) {
      setStatus('verbinde');
      const client = new ProjectXClient(cfg);
      (async () => {
        await client.login();
        const contracts = await Promise.all(symbols.map((s) => client.findContract(s)));
        const hist = await Promise.all(contracts.map((c) => client.history(c.id)));
        if (cancelled) return;
        contracts.forEach((c, i) => addFeed(symbols[i], c.id, hist[i], { contractName: c.name, tickSize: c.tickSize, source: 'ProjectX', delayMin: 0 }));
        const stop = await connectMarketHub(
          cfg,
          () => client.ensureToken(),
          contracts.map((c) => c.id),
          (t) => tick(t.contractId, t.price, t.ts, t.volume),
          (s, err) => {
            if (cancelled) return;
            setStatus(s);
            if (err) setError(err);
          }
        );
        if (cancelled) {
          await stop();
          return;
        }
        cleanups.push(stop);
        // resync the tail every 60 s: corrects volume/OHLC from ticks we missed
        const resync = window.setInterval(async () => {
          for (const c of contracts) {
            try {
              const now = new Date();
              const fresh = await client.bars1m(c.id, new Date(now.getTime() - 15 * 60000), now, 30);
              const f = data.current.get(c.id);
              if (f && fresh.length) {
                f.bars = mergeBars(f.bars, fresh);
                dirty.current = true;
              }
            } catch (e) {
              setError((e as Error).message);
            }
          }
        }, 60000);
        cleanups.push(() => window.clearInterval(resync));
      })().catch((e: Error) => {
        if (cancelled) return;
        setStatus('fehler');
        setError(e.message);
      });
    }

    return () => {
      cancelled = true;
      cleanups.forEach((c) => void c());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cfgKey]);

  return { feeds, status, error };
}
