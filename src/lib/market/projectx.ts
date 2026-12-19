import type { Bar } from '../trend';

export interface ProjectXConfig {
  userName: string;
  apiKey: string;
  apiUrl: string;
  rtcUrl: string;
  symbols: string[];
}

export const PX_DEFAULTS: ProjectXConfig = {
  userName: '',
  apiKey: '',
  apiUrl: 'https://api.topstepx.com',
  rtcUrl: 'https://rtc.topstepx.com',
  symbols: ['NQZ6', 'MNQZ6']
};

export interface PxContract {
  id: string;
  name: string;
  description?: string;
  tickSize?: number;
  tickValue?: number;
}

export class PxError extends Error {}

const trimUrl = (u: string) => u.trim().replace(/\/+$/, '');

/** Month codes for futures symbols. */
const MONTHS = 'FGHJKMNQUVXZ';

/** "NQZ6" → { root: 'NQ', month: 'Z', year: 6 } */
export function parseSymbol(sym: string): { root: string; month: string; year: number } | null {
  const m = /^([A-Z0-9]+?)([FGHJKMNQUVXZ])(\d{1,2})$/.exec(sym.trim().toUpperCase());
  if (!m) return null;
  return { root: m[1], month: m[2], year: Number(m[3]) };
}

/** ProjectX contract ids look like CON.F.US.ENQ.Z25 / CON.F.US.MNQ.Z25. */
export function guessContractId(sym: string, now = new Date()): string | null {
  const p = parseSymbol(sym);
  if (!p || !MONTHS.includes(p.month)) return null;
  const root = p.root === 'NQ' ? 'ENQ' : p.root === 'ES' ? 'EP' : p.root;
  const decade = Math.floor(now.getUTCFullYear() / 10) * 10;
  let year = p.year < 10 ? decade + p.year : 2000 + p.year;
  if (year < now.getUTCFullYear() - 1) year += 10;
  return `CON.F.US.${root}.${p.month}${String(year % 100).padStart(2, '0')}`;
}

export class ProjectXClient {
  token: string | null = null;
  private tokenAt = 0;

  constructor(readonly cfg: ProjectXConfig) {}

  private async post<T>(path: string, body: unknown, auth = true): Promise<T> {
    let res: Response;
    try {
      res = await fetch(trimUrl(this.cfg.apiUrl) + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', accept: 'text/plain', ...(auth && this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
        body: JSON.stringify(body)
      });
    } catch (e) {
      throw new PxError(`Netzwerkfehler zu ${this.cfg.apiUrl} (offline, falsche URL oder CORS blockiert): ${(e as Error).message}`);
    }
    if (res.status === 401 && auth) {
      this.token = null;
      throw new PxError('401 – Token abgelaufen oder ungültig');
    }
    if (!res.ok) throw new PxError(`HTTP ${res.status} bei ${path}`);
    const json = (await res.json()) as T & { success?: boolean; errorCode?: number; errorMessage?: string | null };
    if (json.success === false) throw new PxError(`${path}: ${json.errorMessage || 'Fehlercode ' + json.errorCode}`);
    return json;
  }

  async login(): Promise<void> {
    if (!this.cfg.userName || !this.cfg.apiKey) throw new PxError('Benutzername und API-Key fehlen');
    const r = await this.post<{ token: string }>('/api/Auth/loginKey', { userName: this.cfg.userName, apiKey: this.cfg.apiKey }, false);
    if (!r.token) throw new PxError('Login lieferte kein Token');
    this.token = r.token;
    this.tokenAt = Date.now();
  }

  /** Tokens live ~24 h; refresh after 20 h. */
  async ensureToken(): Promise<string> {
    if (!this.token || Date.now() - this.tokenAt > 20 * 3600_000) await this.login();
    return this.token!;
  }

  async findContract(symbol: string): Promise<PxContract> {
    await this.ensureToken();
    const sym = symbol.trim().toUpperCase();
    const p = parseSymbol(sym);
    const r = await this.post<{ contracts: PxContract[] }>('/api/Contract/search', { searchText: p?.root ?? sym, live: false });
    const list = r.contracts ?? [];
    const guess = guessContractId(sym);
    const hit = list.find((c) => c.name?.toUpperCase() === sym) ?? list.find((c) => guess && c.id?.toUpperCase() === guess);
    if (hit) return hit;
    if (guess) {
      try {
        const s = await this.post<{ contract: PxContract | null }>('/api/Contract/searchById', { contractId: guess });
        if (s.contract) return s.contract;
      } catch {
        /* fall through */
      }
    }
    throw new PxError(`Kontrakt ${sym} nicht gefunden (Treffer: ${list.map((c) => c.name).join(', ') || 'keine'})`);
  }

  /** 1-minute bars in [start, end], oldest first. */
  async bars1m(contractId: string, start: Date, end: Date, limit = 2000): Promise<Bar[]> {
    await this.ensureToken();
    const r = await this.post<{ bars: { t: string; o: number; h: number; l: number; c: number; v: number }[] }>('/api/History/retrieveBars', {
      contractId,
      live: false,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      unit: 2,
      unitNumber: 1,
      limit,
      includePartialBar: true
    });
    return (r.bars ?? [])
      .map((b) => ({ t: Date.parse(b.t), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }))
      .filter((b) => Number.isFinite(b.t))
      .sort((a, b) => a.t - b.t);
  }

  /** Enough history for EMA50 on 15m (≥ 900 one-minute bars), spanning weekends. */
  async history(contractId: string): Promise<Bar[]> {
    const now = new Date();
    let bars = await this.bars1m(contractId, new Date(now.getTime() - 30 * 3600_000), now, 2000);
    if (bars.length < 900) bars = await this.bars1m(contractId, new Date(now.getTime() - 5 * 86400_000), now, 20000);
    return bars.slice(-1500);
  }
}

/** Merge fresh bars into an existing series (same t replaces). */
export function mergeBars(base: Bar[], fresh: Bar[]): Bar[] {
  if (!fresh.length) return base;
  const from = fresh[0].t;
  return [...base.filter((b) => b.t < from), ...fresh].slice(-2000);
}

export interface LiveTick {
  contractId: string;
  price: number;
  ts: number;
  volume: number;
  change?: number;
  changePercent?: number;
}

/** SignalR market hub: quotes + trades for the given contracts. */
export async function connectMarketHub(
  cfg: ProjectXConfig,
  token: () => Promise<string>,
  contractIds: string[],
  onTick: (t: LiveTick) => void,
  onState: (s: 'verbunden' | 'verbinde neu' | 'getrennt', err?: string) => void
): Promise<() => Promise<void>> {
  const signalR = await import('@microsoft/signalr');
  const conn = new signalR.HubConnectionBuilder()
    .withUrl(`${trimUrl(cfg.rtcUrl)}/hubs/market`, {
      skipNegotiation: true,
      transport: signalR.HttpTransportType.WebSockets,
      accessTokenFactory: token
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.Warning)
    .build();

  conn.on('GatewayQuote', (contractId: string, q: Record<string, unknown>) => {
    const price = Number(q.lastPrice);
    if (!Number.isFinite(price) || price <= 0) return;
    const ts = Date.parse(String(q.timestamp ?? q.lastUpdated ?? '')) || Date.now();
    onTick({ contractId, price, ts, volume: 0, change: q.change as number | undefined, changePercent: q.changePercent as number | undefined });
  });
  conn.on('GatewayTrade', (contractId: string, trades: Record<string, unknown>[] | Record<string, unknown>) => {
    for (const t of Array.isArray(trades) ? trades : [trades]) {
      const price = Number(t.price);
      if (!Number.isFinite(price) || price <= 0) continue;
      onTick({ contractId, price, ts: Date.parse(String(t.timestamp ?? '')) || Date.now(), volume: Number(t.volume) || 0 });
    }
  });

  const subscribe = async () => {
    for (const id of contractIds) {
      await conn.invoke('SubscribeContractQuotes', id);
      await conn.invoke('SubscribeContractTrades', id);
    }
  };
  conn.onreconnecting((e) => onState('verbinde neu', e?.message));
  conn.onreconnected(async () => {
    await subscribe().catch(() => undefined);
    onState('verbunden');
  });
  conn.onclose((e) => onState('getrennt', e?.message));

  await conn.start();
  await subscribe();
  onState('verbunden');
  return async () => {
    for (const id of contractIds) {
      await conn.invoke('UnsubscribeContractQuotes', id).catch(() => undefined);
      await conn.invoke('UnsubscribeContractTrades', id).catch(() => undefined);
    }
    await conn.stop();
  };
}
