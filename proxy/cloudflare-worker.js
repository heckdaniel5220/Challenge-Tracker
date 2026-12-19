// Prop Ledger – Cloudflare Worker: CORS-Proxy (Yahoo, Alpaca) + MT5-Bridge.
// Einrichtung: Cloudflare → Workers & Pages → Worker → Edit code → diesen Code einfügen → Deploy.
// Für MT5 zusätzlich: Storage & Databases → D1 → Create (Name z. B. prop-ledger),
// dann Worker → Settings → Bindings → Add → D1 database → Variable name: DB → Deploy.
//
//   GET  /?url=<encoded url>              CORS-Proxy (nur erlaubte Hosts)
//   POST /mt5?ch=<channel>                MT5-EA schickt Kerzen (JSON)
//   GET  /mt5?ch=<channel>&since=<ms>     Prop Ledger liest Kerzen
const ALLOWED = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com', 'data.alpaca.markets'];
const MAX_BARS = 1500;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'APCA-API-KEY-ID, APCA-API-SECRET-KEY, Content-Type',
  'Access-Control-Max-Age': '86400'
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function db(env, fn) {
  try {
    return await fn();
  } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS feeds (ch TEXT PRIMARY KEY, data TEXT NOT NULL, ts INTEGER NOT NULL)').run();
    return await fn();
  }
}

/** Merge pushed bars ([t,o,h,l,c,v], ascending) into the stored series. */
function mergeBars(stored, fresh, full) {
  if (full || !stored.length) return fresh.slice(-MAX_BARS);
  if (!fresh.length) return stored;
  const from = fresh[0][0];
  return stored.filter((b) => b[0] < from).concat(fresh).slice(-MAX_BARS);
}

async function mt5(req, env, url) {
  if (!env.DB) return json({ error: 'D1-Binding "DB" fehlt am Worker' }, 500);
  const ch = url.searchParams.get('ch') || '';
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(ch)) return json({ error: 'Kanal ungültig' }, 400);
  const load = () => db(env, () => env.DB.prepare('SELECT data, ts FROM feeds WHERE ch = ?').bind(ch).first());

  if (req.method === 'POST') {
    const text = await req.text();
    if (text.length > 400000) return json({ error: 'zu groß' }, 413);
    let p;
    try {
      p = JSON.parse(text);
    } catch {
      return json({ error: 'JSON ungültig' }, 400);
    }
    const bars = Array.isArray(p.bars) ? p.bars.filter((b) => Array.isArray(b) && b.length >= 5 && b.every((x) => typeof x === 'number' && isFinite(x))) : [];
    const row = await load();
    const prev = row ? JSON.parse(row.data) : null;
    const sameSymbol = prev && prev.symbol === p.symbol;
    const merged = mergeBars(sameSymbol ? prev.bars : [], bars, !!p.full);
    const now = Date.now();
    const data = { symbol: String(p.symbol || '?').slice(0, 32), digits: Number(p.digits) || 2, bid: Number(p.bid) || null, ask: Number(p.ask) || null, ts: Number(p.ts) || now, updated: now, bars: merged };
    await db(env, () => env.DB.prepare('INSERT INTO feeds (ch, data, ts) VALUES (?, ?, ?) ON CONFLICT(ch) DO UPDATE SET data = excluded.data, ts = excluded.ts').bind(ch, JSON.stringify(data), now).run());
    return json({ ok: true, bars: merged.length });
  }

  const row = await load();
  if (!row) return json({ error: 'Noch keine Daten – läuft der EA in MT5?' }, 404);
  const data = JSON.parse(row.data);
  const since = Number(url.searchParams.get('since')) || 0;
  if (since) data.bars = data.bars.filter((b) => b[0] >= since);
  return json(data);
}

async function proxy(req, url) {
  let u;
  try {
    u = new URL(url.searchParams.get('url'));
  } catch {
    return new Response('url fehlt', { status: 400, headers: cors });
  }
  if (u.protocol !== 'https:' || !ALLOWED.includes(u.hostname)) return new Response('Host nicht erlaubt', { status: 403, headers: cors });
  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Accept: 'application/json' };
  for (const h of ['APCA-API-KEY-ID', 'APCA-API-SECRET-KEY']) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  const r = await fetch(u.toString(), { headers });
  const out = new Response(r.body, { status: r.status, headers: r.headers });
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  out.headers.delete('set-cookie');
  return out;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    try {
      if (url.pathname === '/mt5') return await mt5(req, env, url);
      return await proxy(req, url);
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500);
    }
  }
};
