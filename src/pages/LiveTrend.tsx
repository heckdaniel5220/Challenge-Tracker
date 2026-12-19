import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, KeyRound, Play, Power, Radio } from 'lucide-react';
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, Field, Input, Modal, PageHeader, Tabs } from '../components/ui';
import { useVault } from '../state/vault';
import { analyze, biasFor, ema, labelFor, sessionVwap, type TfTrend, type TrendResult } from '../lib/trend';
import { PX_DEFAULTS, type ProjectXConfig } from '../lib/market/projectx';
import { loadFreeConfig, loadPxConfig, loadTrendSource, saveFreeConfig, savePxConfig, saveTrendSource, type TrendSource } from '../lib/market/config';
import { buildEa, FREE_DEFAULTS, isRth, newChannel, type FreeConfig } from '../lib/market/free';
import eaTemplate from '../../proxy/PropLedgerBridge.mq5?raw';
import workerCode from '../../proxy/cloudflare-worker.js?raw';
import { useLiveMarket, type FeedMode, type FeedStatus, type SymbolFeed } from '../lib/market/useLiveMarket';
import { tradingDay } from '../lib/calc/time';

const UP = '#34d378';
const DOWN = '#ff4d4f';
const FLAT = '#a1a1aa';
const toneColor = (score: number) => (score >= 20 ? UP : score <= -20 ? DOWN : FLAT);
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const hhmmss = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function DirIcon({ score, size = 18 }: { score: number; size?: number }) {
  const I = score >= 20 ? ArrowUpRight : score <= -20 ? ArrowDownRight : ArrowRight;
  return <I size={size} style={{ color: toneColor(score) }} />;
}

/** Horizontal −100..+100 gauge. */
function Gauge({ score, big = false }: { score: number; big?: boolean }) {
  const pos = (Math.max(-100, Math.min(100, score)) + 100) / 2;
  return (
    <div className={`relative w-full ${big ? 'h-3' : 'h-2'} rounded-full`} style={{ background: `linear-gradient(90deg, ${DOWN}cc 0%, ${DOWN}33 30%, #3f3f46 40%, #3f3f46 60%, ${UP}33 70%, ${UP}cc 100%)` }}>
      <div className="absolute top-1/2 h-[calc(100%+10px)] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg shadow-[0_0_10px_rgba(255,255,255,.7)] transition-[left] duration-700" style={{ left: `${pos}%` }} />
      {big && (
        <div className="absolute -bottom-5 flex w-full justify-between font-mono text-[10px] text-muted">
          <span>−100 SHORT</span>
          <span>0</span>
          <span>LONG +100</span>
        </div>
      )}
    </div>
  );
}

function StatusPill({ status, mode }: { status: FeedStatus; mode: FeedMode }) {
  const c = status === 'verbunden' ? UP : status === 'fehler' || status === 'getrennt' ? DOWN : status === 'aus' ? FLAT : '#f5b942';
  return (
    <span className="inline-flex items-center gap-1.5 rounded-sm border border-line px-2 py-1 font-mono text-[11px] uppercase tracking-wide text-muted" data-testid="feed-status">
      <span className={`h-2 w-2 rounded-full ${status === 'verbunden' ? 'animate-pulse' : ''}`} style={{ background: c }} />
      {mode === 'demo' ? 'Demo · ' : ''}
      {status}
    </span>
  );
}

function SignalDots({ tf }: { tf: TfTrend }) {
  return (
    <div className="flex gap-1">
      {tf.signals.map((s) => (
        <span
          key={s.label}
          title={`${s.label}: ${s.value > 0 ? 'bullisch' : s.value < 0 ? 'bärisch' : 'neutral'} (${s.detail})`}
          className="grid h-5 w-5 place-items-center rounded-sm border text-[10px]"
          style={{ borderColor: (s.value > 0 ? UP : s.value < 0 ? DOWN : '#3f3f46') + '99', color: s.value > 0 ? UP : s.value < 0 ? DOWN : FLAT }}
        >
          {s.value > 0 ? '▲' : s.value < 0 ? '▼' : '•'}
        </span>
      ))}
    </div>
  );
}

function MiniChart({ feed }: { feed: SymbolFeed }) {
  const data = useMemo(() => {
    const bars = feed.bars;
    const e21 = ema(bars.map((b) => b.c), 21);
    const day = bars.length ? tradingDay(bars[bars.length - 1].t) : '';
    const from = Math.max(0, bars.length - 180);
    const rows = [];
    let pv = 0, vol = 0;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const inSession = tradingDay(b.t) === day;
      if (inSession) {
        const v = b.v || 1;
        pv += ((b.h + b.l + b.c) / 3) * v;
        vol += v;
      }
      if (i >= from) rows.push({ t: b.t, c: b.c, ema: Math.round(e21[i] * 100) / 100, vwap: inSession && vol ? Math.round((pv / vol) * 100) / 100 : null });
    }
    return rows;
  }, [feed.bars]);
  return (
    <div className="h-[170px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#ffffff10" vertical={false} />
          <XAxis dataKey="t" tickFormatter={(t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} tick={{ fill: '#71717a', fontSize: 10 }} minTickGap={40} axisLine={false} tickLine={false} />
          <YAxis domain={['auto', 'auto']} tick={{ fill: '#71717a', fontSize: 10 }} width={58} axisLine={false} tickLine={false} tickFormatter={(v) => fmt(v, 0)} />
          <Tooltip
            contentStyle={{ background: '#0b0b0c', border: '1px solid #27272a', fontSize: 12 }}
            labelFormatter={(t) => hhmmss(Number(t))}
            formatter={(v: number, n: string) => [fmt(v), n === 'c' ? 'Kurs' : n === 'ema' ? 'EMA 21' : 'VWAP']}
          />
          <Line dataKey="vwap" stroke="#f5b942" strokeWidth={1} strokeDasharray="4 3" dot={false} isAnimationActive={false} connectNulls />
          <Line dataKey="ema" stroke="#60a5fa" strokeWidth={1.2} dot={false} isAnimationActive={false} />
          <Line dataKey="c" stroke="#e4e4e7" strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function SymbolCard({ feed, res }: { feed: SymbolFeed; res: TrendResult }) {
  const closed = !!feed.proxyFor && !isRth();
  const stale = Date.now() - feed.lastTick > 90_000;
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <span className="font-mono text-[15px] font-semibold">{feed.symbol}</span>
          <span className="font-mono text-[10.5px] text-muted">{feed.contractName ?? feed.contractId}</span>
          <Badge tone={feed.delayMin ? 'warn' : 'pos'} title={feed.proxyFor ? `ETF-Ersatz für ${feed.proxyFor}` : undefined}>
            {feed.source} · {feed.delayMin ? `~${feed.delayMin} min verzögert` : 'live'}
          </Badge>
        </span>
      }
      actions={closed ? <Badge>Börse zu</Badge> : stale ? <Badge tone="warn">keine Ticks</Badge> : <Badge tone={res.bias === 'LONG' ? 'pos' : res.bias === 'SHORT' ? 'neg' : 'default'}>{res.bias}</Badge>}
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="num text-[30px] font-medium leading-none" data-testid={`price-${feed.symbol}`}>{fmt(feed.last)}</div>
          <div className="num mt-1.5 text-[12.5px]" style={{ color: feed.change >= 0 ? UP : DOWN }}>
            {feed.change >= 0 ? '+' : ''}
            {fmt(feed.change)} ({feed.changePct >= 0 ? '+' : ''}
            {fmt(feed.changePct)} %) <span className="text-muted">seit Session-Open</span>
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1 text-[15px] font-semibold" style={{ color: toneColor(res.score) }}>
            <DirIcon score={res.score} />
            {res.label}
          </div>
          <div className="num mt-1 text-[12px] text-muted">
            Score {res.score > 0 ? '+' : ''}
            {res.score} · ADX Ø {fmt(res.strength, 0)}
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Gauge score={res.score} />
      </div>
      <table className="mt-4 w-full text-[12.5px]">
        <thead>
          <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <th className="pb-1.5 font-normal">TF</th>
            <th className="pb-1.5 font-normal">Richtung</th>
            <th className="pb-1.5 font-normal" title="Kurs/EMA21 · EMA-Staffel · EMA21-Steigung · DI · Kurs/VWAP">Signale</th>
            <th className="pb-1.5 text-right font-normal">ADX</th>
            <th className="pb-1.5 text-right font-normal">Score</th>
          </tr>
        </thead>
        <tbody>
          {res.tfs.map((tf) => {
            const s = tf.score * 20;
            return (
              <tr key={tf.minutes} className="border-t border-line/60">
                <td className="py-1.5 font-mono">{tf.minutes}m</td>
                <td className="py-1.5">
                  <span className="inline-flex items-center gap-1" style={{ color: toneColor(s) }}>
                    <DirIcon score={s} size={14} />
                    {labelFor(s).replace('Starker ', '')}
                  </span>
                  {!tf.enough && <span className="ml-1 text-[10.5px] text-warn">(wenig Daten)</span>}
                </td>
                <td className="py-1.5">
                  <SignalDots tf={tf} />
                </td>
                <td className="num py-1.5 text-right" style={{ color: tf.adx >= 25 ? undefined : FLAT }}>
                  {fmt(tf.adx, 0)}
                </td>
                <td className="num py-1.5 text-right" style={{ color: toneColor(s) }}>
                  {tf.score > 0 ? '+' : ''}
                  {tf.score}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-3">
        <MiniChart feed={feed} />
        <div className="mt-1 flex gap-4 font-mono text-[10.5px] text-muted">
          <span>
            <span className="mr-1 inline-block h-0.5 w-3 bg-[#e4e4e7] align-middle" />
            1m Close
          </span>
          <span>
            <span className="mr-1 inline-block h-0.5 w-3 bg-[#60a5fa] align-middle" />
            EMA 21
          </span>
          <span>
            <span className="mr-1 inline-block h-0.5 w-3 bg-[#f5b942] align-middle" />
            Session-VWAP {fmt(sessionVwap(feed.bars))}
          </span>
        </div>
      </div>
    </Card>
  );
}

function ConfigModal({ initial, onSave, onClose, onDelete }: { initial: ProjectXConfig; onSave: (c: ProjectXConfig) => void; onClose: () => void; onDelete: () => void }) {
  const [c, setC] = useState<ProjectXConfig>(initial);
  const [syms, setSyms] = useState(initial.symbols.join(', '));
  const ok = c.userName.trim() && c.apiKey.trim();
  return (
    <Modal
      title="ProjectX-Zugang"
      onClose={onClose}
      footer={
        <>
          {initial.apiKey && (
            <button className="btn btn-danger mr-auto" onClick={onDelete}>
              Zugang löschen
            </button>
          )}
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            className="btn btn-primary"
            disabled={!ok}
            onClick={() => onSave({ ...c, userName: c.userName.trim(), apiKey: c.apiKey.trim(), symbols: syms.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean) })}
          >
            Speichern
          </button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Benutzername (ProjectX / Firm-Login)">
          <Input value={c.userName} onChange={(e) => setC({ ...c, userName: e.target.value })} autoComplete="off" />
        </Field>
        <Field label="API-Key" hint="Wird mit deinem Master-Passwort verschlüsselt (AES-GCM) gespeichert.">
          <Input type="password" value={c.apiKey} onChange={(e) => setC({ ...c, apiKey: e.target.value })} autoComplete="off" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="API-URL" hint="TopstepX: api.topstepx.com · andere Firms: api.<firm>.projectx.com">
            <Input value={c.apiUrl} onChange={(e) => setC({ ...c, apiUrl: e.target.value })} />
          </Field>
          <Field label="Realtime-URL (SignalR)" hint="TopstepX: rtc.topstepx.com · sonst rtc.<firm>.projectx.com">
            <Input value={c.rtcUrl} onChange={(e) => setC({ ...c, rtcUrl: e.target.value })} />
          </Field>
        </div>
        <Field label="Kontrakte" hint="Bei Rollover anpassen, z. B. NQH7, MNQH7">
          <Input value={syms} onChange={(e) => setSyms(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function FreeConfigModal({ initial, onSave, onClose }: { initial: FreeConfig; onSave: (c: FreeConfig) => void; onClose: () => void }) {
  const [c, setC] = useState<FreeConfig>(() => ({ ...initial, mt5Channel: initial.mt5Channel || newChannel() }));
  const [syms, setSyms] = useState(initial.yahooSymbols.join(', '));
  const [copied, setCopied] = useState(false);
  const ok = !!c.proxyUrl.trim() || !!(c.alpacaKey.trim() && c.alpacaSecret.trim());
  const downloadEa = () => {
    const blob = new Blob([buildEa(eaTemplate, c)], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'PropLedgerBridge.mq5';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <Modal
      title="Kostenlose Marktdaten"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button className="btn btn-primary" disabled={!ok} onClick={() => onSave({ ...c, proxyUrl: c.proxyUrl.trim(), yahooSymbols: syms.split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean) })}>
            Speichern & verbinden
          </button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted">1 · Yahoo Finance – NQ/MNQ-Futures, ~10 min verzögert, 23 h</div>
          <Field label="Proxy-URL (Cloudflare Worker)" hint="z. B. https://prop-proxy.deinname.workers.dev">
            <Input value={c.proxyUrl} onChange={(e) => setC({ ...c, proxyUrl: e.target.value })} placeholder="https://….workers.dev" />
          </Field>
          <Field label="Yahoo-Symbole" hint="Front-Month fortlaufend, kein Rollover nötig">
            <Input value={syms} onChange={(e) => setSyms(e.target.value)} />
          </Field>
          <div className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-muted">2 · Alpaca – QQQ in Echtzeit (9:30–16:00 ET)</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="API Key ID">
              <Input value={c.alpacaKey} onChange={(e) => setC({ ...c, alpacaKey: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Secret Key">
              <Input type="password" value={c.alpacaSecret} onChange={(e) => setC({ ...c, alpacaSecret: e.target.value })} autoComplete="off" />
            </Field>
          </div>
          <Field label="ETF-Symbol" hint="QQQ bildet den Nasdaq-100 ab – gleiche Richtung wie NQ">
            <Input value={c.etfSymbol} onChange={(e) => setC({ ...c, etfSymbol: e.target.value.toUpperCase() })} />
          </Field>
          <div className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-muted">3 · MetaTrader 5 (z. B. Vantage) – NAS100 live, 23 h</div>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={c.mt5Enabled} onChange={(e) => setC({ ...c, mt5Enabled: e.target.checked })} data-testid="mt5-enabled" />
            MT5-Bridge nutzen (braucht Proxy-URL + D1-Binding am Worker)
          </label>
          {c.mt5Enabled && (
            <div className="grid gap-2 rounded-sm border border-line p-3 text-[12.5px]">
              <Field label="Kanal-ID (geheim halten, steckt im EA)">
                <div className="flex gap-2">
                  <Input value={c.mt5Channel} readOnly className="font-mono" data-testid="mt5-channel" />
                  <button className="btn btn-sm" onClick={() => setC({ ...c, mt5Channel: newChannel() })} title="Neue Kanal-ID – danach EA neu herunterladen">
                    Neu
                  </button>
                </div>
              </Field>
              <button className="btn btn-primary" disabled={!c.proxyUrl.trim()} onClick={downloadEa} data-testid="mt5-download">
                EA herunterladen (PropLedgerBridge.mq5)
              </button>
              <ol className="list-decimal space-y-1 pl-4 text-muted">
                <li>
                  Cloudflare: <b>Storage &amp; Databases → D1 → Create</b> (Name <code>prop-ledger</code>). Dann Worker <code>prop-proxy</code> → <b>Settings → Bindings → Add → D1 database</b>, Variable name <code>DB</code> → Datenbank wählen → <b>Deploy</b>. Worker-Code rechts muss die neue Version sein.
                </li>
                <li>
                  MT5: <b>Datei → Dateiordner öffnen</b> → <code>MQL5\Experts</code> → EA-Datei hineinkopieren → im Navigator rechtsklick <b>Experts → Aktualisieren</b>.
                </li>
                <li>
                  <b>Extras → Optionen → Expert Advisors</b>: „Algo-Trading erlauben“ + „WebRequest für folgende URLs erlauben“ → <code>{c.proxyUrl.trim() || 'deine Proxy-URL'}</code> hinzufügen.
                </li>
                <li>
                  NAS100-Chart öffnen (bei Vantage <code>NAS100</code>) → EA <b>PropLedgerBridge</b> auf den Chart ziehen → OK. Oben links im Chart steht dann „→ Prop Ledger OK“.
                </li>
              </ol>
              <p className="text-[11.5px] text-muted">Der EA handelt nicht, er liest nur Kurse. Daten kommen, solange MT5 läuft.</p>
            </div>
          )}
          <p className="text-[11.5px] text-muted">Keys werden mit deinem Master-Passwort verschlüsselt gespeichert. Eine Quelle reicht, mehrere zusammen sind am besten.</p>
        </div>
        <div className="grid content-start gap-2 text-[12.5px]">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Einrichtung (einmalig, ~5 min, 0 $)</div>
          <ol className="list-decimal space-y-1.5 pl-4 text-muted">
            <li>
              <span className="text-fg">Cloudflare:</span> kostenlos registrieren auf dash.cloudflare.com → <b>Workers &amp; Pages</b> → <b>Create</b> → <b>Create Worker</b> → Name z. B. <code>prop-proxy</code> → <b>Deploy</b>.
            </li>
            <li>
              <b>Edit code</b> → alles löschen → Code unten einfügen → <b>Deploy</b>. Die angezeigte <code>…workers.dev</code>-URL oben als Proxy-URL eintragen.
            </li>
            <li>
              <span className="text-fg">Alpaca:</span> kostenlos registrieren auf alpaca.markets (kein Geld einzahlen nötig) → Dashboard auf <b>Paper Trading</b> → rechts <b>API Keys</b> → <b>Generate</b> → Key ID + Secret oben eintragen.
            </li>
          </ol>
          <div className="mt-2 flex items-center justify-between">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Worker-Code</span>
            <button
              className="btn btn-sm"
              onClick={() => {
                void navigator.clipboard.writeText(workerCode);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? 'Kopiert ✓' : 'Code kopieren'}
            </button>
          </div>
          <pre className="max-h-[260px] overflow-auto rounded-sm border border-line bg-black/60 p-2 font-mono text-[10.5px] leading-snug text-muted">{workerCode}</pre>
        </div>
      </div>
    </Modal>
  );
}

export default function LiveTrendPage() {
  const { key } = useVault();
  const [cfg, setCfg] = useState<ProjectXConfig | null>(null);
  const [free, setFree] = useState<FreeConfig | null>(null);
  const [source, setSource] = useState<TrendSource>('free');
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<FeedMode>('off');
  const [editing, setEditing] = useState<'px' | 'free' | null>(null);
  const [, setNow] = useState(0);
  const { feeds, status, error } = useLiveMarket(cfg, free, mode);

  useEffect(() => {
    if (!key) return;
    void Promise.all([loadPxConfig(key), loadFreeConfig(key), loadTrendSource()]).then(([p, f, src]) => {
      setCfg(p);
      setFree(f);
      setSource(src);
      setLoaded(true);
      if (src === 'projectx' && p) setMode('live');
      if (src === 'free' && f) setMode('free');
    });
  }, [key]);
  useEffect(() => {
    const iv = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(iv);
  }, []);

  const configured = source === 'free' ? !!free : !!cfg;
  const connect = () => setMode(source === 'free' ? 'free' : 'live');
  const switchSource = (s: TrendSource) => {
    setSource(s);
    void saveTrendSource(s);
    setMode(s === 'free' ? (free ? 'free' : 'off') : cfg ? 'live' : 'off');
  };

  const results = useMemo(() => feeds.map((f) => ({ feed: f, res: analyze(f.bars) })), [feeds]);
  // Primary: real-time feeds that are actually ticking (e.g. QQQ during RTH), else everything else.
  const realtime = results.filter((r) => !r.feed.delayMin && (!r.feed.proxyFor || isRth()) && Date.now() - r.feed.lastTick < 120_000);
  const futures = results.filter((r) => !r.feed.proxyFor);
  const primary = realtime.length ? realtime : futures.length ? futures : results;
  const combined = primary.length ? Math.round(primary.reduce((s, r) => s + r.res.score, 0) / primary.length) : 0;
  const allAgree = results.length > 1 && results.every((r) => r.res.bias === results[0].res.bias);
  const lastTick = Math.max(0, ...primary.map((r) => r.feed.lastTick));
  const delay = Math.max(0, ...primary.map((r) => r.feed.delayMin));
  const label = labelFor(combined);
  const bias = biasFor(combined);
  const basis = mode === 'demo' ? 'Demo-Daten (Random Walk)' : `${primary.map((r) => r.feed.symbol).join(' + ')} · ${delay ? `~${delay} min verzögert` : 'live'}`;

  const savePx = async (c: ProjectXConfig) => {
    if (!key) return;
    await savePxConfig(key, c);
    setCfg(c);
    setEditing(null);
    setMode('live');
  };
  const removePx = async () => {
    if (!key) return;
    await savePxConfig(key, null);
    setCfg(null);
    setEditing(null);
    setMode('off');
  };
  const saveFree = async (c: FreeConfig) => {
    if (!key) return;
    await saveFreeConfig(key, c);
    setFree(c);
    setEditing(null);
    setMode('free');
  };

  return (
    <div>
      <PageHeader
        title="Live-Trend"
        sub={source === 'free' ? `${(free?.yahooSymbols ?? FREE_DEFAULTS.yahooSymbols).join(' / ')} (Yahoo) + ${free?.etfSymbol || 'QQQ'} (Alpaca)${free?.mt5Enabled ? ' + MT5' : ''} · Multi-Timeframe 1m · 5m · 15m` : `${(cfg?.symbols ?? PX_DEFAULTS.symbols).join(' / ')} · Multi-Timeframe 1m · 5m · 15m · ProjectX Gateway`}
        actions={
          <>
            <StatusPill status={status} mode={mode} />
            {mode === 'live' || mode === 'free' ? (
              <button className="btn" onClick={() => setMode('off')}>
                <Power size={14} className="mr-1.5 inline" />
                Trennen
              </button>
            ) : (
              <button className="btn btn-primary" disabled={!configured} onClick={connect} title={configured ? '' : 'Erst Datenquelle einrichten'}>
                <Radio size={14} className="mr-1.5 inline" />
                Verbinden
              </button>
            )}
            <button className={`btn ${mode === 'demo' ? 'btn-primary' : ''}`} onClick={() => setMode(mode === 'demo' ? 'off' : 'demo')} data-testid="demo-toggle">
              <Play size={14} className="mr-1.5 inline" />
              Demo
            </button>
            <button className="btn" onClick={() => setEditing(source === 'free' ? 'free' : 'px')} data-testid="source-config">
              <KeyRound size={14} className="mr-1.5 inline" />
              {source === 'free' ? 'Datenquelle einrichten' : 'ProjectX-Zugang'}
            </button>
          </>
        }
      />

      <div className="mb-4">
        <Tabs<TrendSource>
          tabs={[
            { value: 'free', label: 'Kostenlos · Yahoo + Alpaca' },
            { value: 'projectx', label: 'ProjectX (29 $/Monat)' }
          ]}
          value={source}
          onChange={switchSource}
        />
      </div>

      {error && (
        <div className="mb-4 rounded-sm border border-neg/40 bg-neg/10 px-3 py-2 text-[13px] text-neg" data-testid="feed-error">
          {error}
        </div>
      )}

      {mode === 'off' && (
        <Card>
          <div className="py-8 text-center">
            <div className="text-[15px] font-medium">{loaded && !configured ? (source === 'free' ? 'Kostenlose Datenquelle noch nicht eingerichtet' : 'Kein ProjectX-Zugang hinterlegt') : 'Feed getrennt'}</div>
            <p className="mx-auto mt-2 max-w-xl text-[13px] text-muted">
              {source === 'free'
                ? 'NQ/MNQ-Futures von Yahoo Finance (~10 min verzögert, fast 24 h) plus QQQ in Echtzeit über Alpaca während der US-Börsenzeit. Während 9:30–16:00 ET bestimmt der Echtzeit-Feed das Gesamturteil, sonst die Futures.'
                : 'Holt 1-Minuten-Bars über die ProjectX-REST-API und streamt Quotes & Trades über den SignalR-Market-Hub.'}{' '}
              Bewertet wird auf 1m, 5m und 15m: EMA 9/21/50, EMA-21-Steigung, ADX/DMI(14) und Session-VWAP – gewichtet 1 : 2 : 3, gedämpft bei ADX &lt; 25.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {configured ? (
                <button className="btn btn-primary" onClick={connect}>
                  Verbinden
                </button>
              ) : (
                <button className="btn btn-primary" onClick={() => setEditing(source === 'free' ? 'free' : 'px')}>
                  {source === 'free' ? 'Jetzt einrichten (0 $)' : 'ProjectX einrichten'}
                </button>
              )}
              <button className="btn" onClick={() => setMode('demo')}>
                Demo-Feed starten
              </button>
            </div>
          </div>
        </Card>
      )}

      {mode !== 'off' && !results.length && !error && (
        <Card>
          <div className="py-10 text-center text-sm text-muted">Lade Kurse & Historie …</div>
        </Card>
      )}

      {results.length > 0 && (
        <>
          <section className="card relative mb-4 overflow-hidden px-5 pb-8 pt-5" data-testid="trend-hero">
            <div className="pointer-events-none absolute inset-0 opacity-25" style={{ background: `radial-gradient(ellipse at 15% 0%, ${toneColor(combined)}55, transparent 60%)` }} />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
                  Markt jetzt · Basis {basis} · Stand {lastTick ? hhmmss(lastTick) : '–'}
                </div>
                <div className="mt-2 flex items-center gap-2 text-[38px] font-semibold leading-none tracking-[-0.03em]" style={{ color: toneColor(combined) }} data-testid="trend-label">
                  <DirIcon score={combined} size={40} />
                  {label}
                </div>
                <div className="mt-2 text-[13px] text-muted">
                  Bias <span style={{ color: toneColor(combined) }}>{bias}</span> · Score {combined > 0 ? '+' : ''}
                  {combined} / 100
                  {results.length > 1 && (allAgree ? <span className="text-fg"> · {results.map((r) => r.feed.symbol).join(' & ')} einig</span> : <span className="text-warn"> · Feeds uneinig</span>)}
                  {primary[0].res.agree ? ' · alle Timeframes gleichgerichtet' : ' · Timeframes gemischt'}
                </div>
              </div>
              <div className="flex gap-6">
                {primary[0].res.tfs.map((tf) => {
                  const avg = Math.round((primary.reduce((s, r) => s + (r.res.tfs.find((x) => x.minutes === tf.minutes)?.score ?? 0), 0) / primary.length) * 20);
                  return (
                    <div key={tf.minutes} className="text-center">
                      <div className="font-mono text-[10.5px] uppercase text-muted">{tf.minutes}m</div>
                      <div className="mt-1 flex justify-center">
                        <DirIcon score={avg} size={26} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="relative mt-5">
              <Gauge score={combined} big />
            </div>
          </section>
          <div className={`grid gap-4 ${results.length > 2 ? 'xl:grid-cols-2 min-[1800px]:grid-cols-3' : 'xl:grid-cols-2'}`}>
            {results.map((r) => (
              <SymbolCard key={r.feed.contractId} feed={r.feed} res={r.res} />
            ))}
          </div>
          <p className="mt-3 text-[11.5px] text-muted">
            Signale je Timeframe (je ±1): Kurs vs. EMA 21 · EMA 9/21/50-Staffel · EMA-21-Steigung über 5 Bars · +DI vs. −DI · Kurs vs. Session-VWAP (ab 18:00 ET). Totzonen skalieren mit ATR(14). Gesamt = gewichteter Schnitt 1m:5m:15m = 1:2:3, je
            Timeframe gedämpft mit ADX/25 (min. 0,3). ≥ +20 Aufwärts, ≥ +60 stark, ≤ −20 Abwärts. Bei verzögerten Daten ist das 1m-Signal kaum aussagekräftig – 5m/15m zählen.
          </p>
        </>
      )}

      {editing === 'px' && <ConfigModal initial={cfg ?? PX_DEFAULTS} onSave={(c) => void savePx(c)} onClose={() => setEditing(null)} onDelete={() => void removePx()} />}
      {editing === 'free' && <FreeConfigModal initial={free ?? FREE_DEFAULTS} onSave={(c) => void saveFree(c)} onClose={() => setEditing(null)} />}
    </div>
  );
}
