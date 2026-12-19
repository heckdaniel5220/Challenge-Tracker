import type { Bar } from '../trend';

/** Free data: Yahoo Finance futures (≈10 min delayed, via CORS proxy) + Alpaca IEX (real-time ETF proxy). */
export interface FreeConfig {
  proxyUrl: string;
  yahooSymbols: string[];
  alpacaKey: string;
  alpacaSecret: string;
  etfSymbol: string;
}

export const FREE_DEFAULTS: FreeConfig = {
  proxyUrl: '',
  yahooSymbols: ['NQ=F', 'MNQ=F'],
  alpacaKey: '',
  alpacaSecret: '',
  etfSymbol: 'QQQ'
};

export class FeedError extends Error {}

export function proxied(proxyUrl: string, target: string): string {
  const p = proxyUrl.trim();
  if (!p) return target;
  return p.includes('{url}') ? p.replace('{url}', encodeURIComponent(target)) : `${p.replace(/\/+$/, '')}/?url=${encodeURIComponent(target)}`;
}

interface YahooChart {
  chart: {
    result?: {
      meta?: { symbol?: string; regularMarketPrice?: number; exchangeDataDelayedBy?: number };
      timestamp?: number[];
      indicators: { quote: { open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: (number | null)[]; volume: (number | null)[] }[] };
    }[];
    error?: { description?: string } | null;
  };
}

export function parseYahoo(json: YahooChart): { bars: Bar[]; delayMin: number; price: number } {
  const r = json.chart?.result?.[0];
  if (!r) throw new FeedError(json.chart?.error?.description || 'Yahoo: keine Daten');
  const q = r.indicators.quote[0];
  const bars: Bar[] = [];
  (r.timestamp ?? []).forEach((ts, i) => {
    const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
    if (o == null || h == null || l == null || c == null) return;
    bars.push({ t: ts * 1000, o, h, l, c, v: q.volume[i] ?? 0 });
  });
  const price = r.meta?.regularMarketPrice ?? bars[bars.length - 1]?.c ?? NaN;
  return { bars, delayMin: r.meta?.exchangeDataDelayedBy ?? 10, price };
}

export async function fetchYahoo(cfg: FreeConfig, symbol: string, range = '5d'): Promise<{ bars: Bar[]; delayMin: number; price: number }> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=${range}&includePrePost=true`;
  let res: Response;
  try {
    res = await fetch(proxied(cfg.proxyUrl, url));
  } catch (e) {
    throw new FeedError(`Yahoo nicht erreichbar${cfg.proxyUrl ? ' (Proxy-URL prüfen)' : ' – Proxy-URL fehlt (CORS)'}: ${(e as Error).message}`);
  }
  if (!res.ok) throw new FeedError(`Yahoo ${symbol}: HTTP ${res.status}`);
  return parseYahoo((await res.json()) as YahooChart);
}

const alpacaHeaders = (cfg: FreeConfig) => ({ 'APCA-API-KEY-ID': cfg.alpacaKey.trim(), 'APCA-API-SECRET-KEY': cfg.alpacaSecret.trim() });

/** Real-time IEX 1-minute bars (free plan). Tries direct, then via proxy. */
export async function fetchAlpacaBars(cfg: FreeConfig, symbol: string, sinceMs: number): Promise<Bar[]> {
  const out: Bar[] = [];
  let token = '';
  for (let page = 0; page < 5; page++) {
    const url = `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/bars?timeframe=1Min&feed=iex&sort=asc&limit=10000&start=${new Date(sinceMs).toISOString()}${token ? `&page_token=${token}` : ''}`;
    let res: Response;
    try {
      res = await fetch(url, { headers: alpacaHeaders(cfg) });
    } catch {
      if (!cfg.proxyUrl) throw new FeedError('Alpaca nicht erreichbar (CORS) – Proxy-URL eintragen');
      res = await fetch(proxied(cfg.proxyUrl, url), { headers: alpacaHeaders(cfg) });
    }
    if (res.status === 401 || res.status === 403) throw new FeedError('Alpaca: Key/Secret ungültig');
    if (!res.ok) throw new FeedError(`Alpaca ${symbol}: HTTP ${res.status}`);
    const j = (await res.json()) as { bars: { t: string; o: number; h: number; l: number; c: number; v: number }[] | null; next_page_token?: string | null };
    for (const b of j.bars ?? []) out.push({ t: Date.parse(b.t), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
    if (!j.next_page_token) break;
    token = j.next_page_token;
  }
  return out;
}

/** Alpaca IEX websocket: trades for one symbol. Returns a stop function. */
export function streamAlpaca(
  cfg: FreeConfig,
  symbol: string,
  onTrade: (price: number, ts: number, size: number) => void,
  onState: (s: 'verbunden' | 'verbinde neu' | 'getrennt', err?: string) => void
): () => void {
  let ws: WebSocket | null = null;
  let stopped = false;
  let retry = 0;
  let timer: number | undefined;
  const open = () => {
    ws = new WebSocket('wss://stream.data.alpaca.markets/v2/iex');
    ws.onmessage = (ev) => {
      let msgs: Record<string, unknown>[];
      try {
        msgs = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      for (const m of msgs) {
        if (m.T === 'success' && m.msg === 'connected') ws?.send(JSON.stringify({ action: 'auth', key: cfg.alpacaKey.trim(), secret: cfg.alpacaSecret.trim() }));
        else if (m.T === 'success' && m.msg === 'authenticated') {
          retry = 0;
          ws?.send(JSON.stringify({ action: 'subscribe', trades: [symbol] }));
          onState('verbunden');
        } else if (m.T === 'error') onState('getrennt', `Alpaca-Stream: ${m.msg} (${m.code})`);
        else if (m.T === 't') onTrade(Number(m.p), Date.parse(String(m.t)) || Date.now(), Number(m.s) || 0);
      }
    };
    ws.onclose = () => {
      if (stopped) return;
      onState('verbinde neu');
      timer = window.setTimeout(open, Math.min(30000, 1000 * 2 ** retry++));
    };
  };
  open();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    ws?.close();
  };
}

/** US regular trading hours (Mo–Fr 9:30–16:00 America/New_York). */
export function isRth(ts = Date.now()): boolean {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(ts));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  if (g('weekday') === 'Sat' || g('weekday') === 'Sun') return false;
  const m = Number(g('hour')) * 60 + Number(g('minute'));
  return m >= 570 && m < 960;
}
