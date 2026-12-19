// Prop Ledger – CORS-Proxy für kostenlose Marktdaten (Yahoo Finance, Alpaca).
// Cloudflare → Workers & Pages → Create → Worker → diesen Code einfügen → Deploy.
// Aufruf: https://<name>.<account>.workers.dev/?url=<encoded target url>
const ALLOWED = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com', 'data.alpaca.markets'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'APCA-API-KEY-ID, APCA-API-SECRET-KEY, Content-Type',
  'Access-Control-Max-Age': '86400'
};

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const target = new URL(req.url).searchParams.get('url');
    let u;
    try {
      u = new URL(target);
    } catch {
      return new Response('url fehlt', { status: 400, headers: cors });
    }
    if (u.protocol !== 'https:' || !ALLOWED.includes(u.hostname)) return new Response('Host nicht erlaubt', { status: 403, headers: cors });
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Accept: 'application/json' };
    for (const h of ['APCA-API-KEY-ID', 'APCA-API-SECRET-KEY']) {
      const v = req.headers.get(h);
      if (v) headers[h] = v;
    }
    const r = await fetch(u.toString(), { headers, cf: { cacheTtl: 5 } });
    const out = new Response(r.body, { status: r.status, headers: r.headers });
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    out.headers.delete('set-cookie');
    return out;
  }
};
