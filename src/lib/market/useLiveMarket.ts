import { useEffect, useRef, useState } from 'react';
import { applyTick, type Bar } from '../trend';
import { tradingDay } from '../calc/time';
import { connectMarketHub, mergeBars, ProjectXClient, type ProjectXConfig } from './projectx';
import { MarketSim } from './sim';

export type FeedMode = 'off' | 'live' | 'demo';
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

export function useLiveMarket(cfg: ProjectXConfig | null, mode: FeedMode) {
  const [feeds, setFeeds] = useState<SymbolFeed[]>([]);
  const [status, setStatus] = useState<FeedStatus>('aus');
  const [error, setError] = useState<string | null>(null);
  const data = useRef<Map<string, SymbolFeed>>(new Map());
  const dirty = useRef(false);
  const cfgKey = cfg ? JSON.stringify([cfg.userName, cfg.apiKey, cfg.apiUrl, cfg.rtcUrl, cfg.symbols]) : '';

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
    const addFeed = (symbol: string, contractId: string, bars: Bar[], extra: Partial<SymbolFeed> = {}) => {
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
      symbols.forEach((s, i) => addFeed(s, `DEMO.${s}`, hist.map((b) => ({ ...b, v: i ? b.v * 3 : b.v })), { contractName: s }));
      setStatus('verbunden');
      const iv = window.setInterval(() => {
        const p = sim.step(1 / 150);
        symbols.forEach((s, i) => tick(`DEMO.${s}`, i ? p + basis() : p, Date.now(), 1 + Math.round(Math.random() * 5)));
      }, 400);
      cleanups.push(() => window.clearInterval(iv));
    } else if (cfg) {
      setStatus('verbinde');
      const client = new ProjectXClient(cfg);
      (async () => {
        await client.login();
        const contracts = await Promise.all(symbols.map((s) => client.findContract(s)));
        const hist = await Promise.all(contracts.map((c) => client.history(c.id)));
        if (cancelled) return;
        contracts.forEach((c, i) => addFeed(symbols[i], c.id, hist[i], { contractName: c.name, tickSize: c.tickSize }));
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
