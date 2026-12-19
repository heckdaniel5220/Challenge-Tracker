import { describe, expect, it } from 'vitest';

// In-memory stand-in for Cloudflare D1 (only what the worker uses).
function fakeD1() {
  let table: Map<string, { data: string; ts: number }> | null = null;
  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...a: unknown[]) {
          args = a;
          return stmt;
        },
        async first() {
          if (!table) throw new Error('D1_ERROR: no such table: feeds');
          return table.get(String(args[0])) ?? null;
        },
        async run() {
          if (sql.startsWith('CREATE')) table ??= new Map();
          else {
            if (!table) throw new Error('D1_ERROR: no such table: feeds');
            table.set(String(args[0]), { data: String(args[1]), ts: Number(args[2]) });
          }
          return { success: true };
        }
      };
      return stmt;
    }
  };
}

const path = '../../../proxy/cloudflare-worker.js';
const CH = 'abcdefghijklmnop1234';

describe('cloudflare worker mt5 bridge', async () => {
  const worker = (await import(/* @vite-ignore */ path)).default as { fetch: (r: Request, env: unknown) => Promise<Response> };
  const env = { DB: fakeD1() };
  const post = (body: unknown) => worker.fetch(new Request(`https://w.dev/mt5?ch=${CH}`, { method: 'POST', body: JSON.stringify(body) }), env);
  const get = (q = '') => worker.fetch(new Request(`https://w.dev/mt5?ch=${CH}${q}`), env);
  const bar = (i: number, c = 100 + i) => [i * 60000, c, c + 1, c - 1, c, 10];

  it('404 before any push, then stores and merges bars', async () => {
    expect((await get()).status).toBe(404);
    let r = await post({ symbol: 'NAS100', digits: 2, full: true, bid: 105, ts: 1, bars: [0, 1, 2, 3, 4, 5].map((i) => bar(i)) });
    expect(r.status).toBe(200);
    r = await post({ symbol: 'NAS100', full: false, bid: 200, bars: [bar(5, 150), bar(6, 160)] });
    expect(await r.json()).toMatchObject({ ok: true, bars: 7 });
    const all = await (await get()).json();
    expect(all.symbol).toBe('NAS100');
    expect(all.bars).toHaveLength(7);
    expect(all.bars[5][4]).toBe(150);
    expect(all.bid).toBe(200);
    const tail = await (await get('&since=300000')).json();
    expect(tail.bars.map((b: number[]) => b[0])).toEqual([300000, 360000]);
  });
  it('rejects bad channels and keeps proxy host allowlist', async () => {
    expect((await worker.fetch(new Request('https://w.dev/mt5?ch=short'), env)).status).toBe(400);
    const r = await worker.fetch(new Request('https://w.dev/?url=' + encodeURIComponent('https://evil.example.com/')), env);
    expect(r.status).toBe(403);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
  });
  it('reports a missing D1 binding', async () => {
    const r = await worker.fetch(new Request(`https://w.dev/mt5?ch=${CH}`), {});
    expect(r.status).toBe(500);
    expect((await r.json()).error).toMatch(/DB/);
  });
});
