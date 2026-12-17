import { useEffect, useMemo, useState } from 'react';
import { accountOption } from '../lib/refId';
import { Link } from 'react-router-dom';
import { useData } from '../state/data';
import { Badge, Card, Field, PageHeader, Select } from '../components/ui';
import { FILL_FIELDS, PRESETS, TRADE_FIELDS, autoMap, type Mapping } from '../lib/import/presets';
import { parseCsv } from '../lib/import/csv';
import { convertRows, isDuplicate, type Row } from '../lib/import/convert';
import { buildTrade } from '../db/repo';
import { db, getMeta, setMeta } from '../db/db';
import { META_KEYS } from '../db/settings';
import type { Trade } from '../db/types';
import { formatBerlin } from '../lib/calc/time';
import { money } from '../lib/format';
import { detectCopierClusters } from '../lib/calc/copier';

const TZS = ['Europe/Berlin', 'America/New_York', 'America/Chicago', 'UTC', 'Europe/London'];

export default function ImportPage() {
  const d = useData();
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: Row[] } | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [tz, setTz] = useState(preset.timezone);
  const [dateOrder, setDateOrder] = useState<'MDY' | 'DMY'>(preset.dateOrder);
  const [defaultAcc, setDefaultAcc] = useState('');
  const [accountMap, setAccountMap] = useState<Record<string, string>>({});
  const [result, setResult] = useState<string>('');

  // load saved mapping (per preset/platform) or auto-map
  useEffect(() => {
    if (!file) return;
    void (async () => {
      const saved = await getMeta<{ mapping: Mapping; tz: string; dateOrder: 'MDY' | 'DMY' } | null>(META_KEYS.mapping(presetId), null);
      const auto = autoMap(preset, file.headers);
      const m: Mapping = { ...auto };
      if (saved) for (const [k, v] of Object.entries(saved.mapping)) if (v && file.headers.includes(v)) m[k] = v;
      setMapping(m);
      setTz(saved?.tz ?? preset.timezone);
      setDateOrder(saved?.dateOrder ?? preset.dateOrder);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, presetId]);

  const rawAccounts = useMemo(() => {
    if (!file || !mapping.account) return [] as string[];
    return Array.from(new Set(file.rows.map((r) => (r[mapping.account!] ?? '').trim()).filter(Boolean)));
  }, [file, mapping.account]);

  useEffect(() => {
    // auto-match raw account names to accounts by accountId / label
    const m: Record<string, string> = {};
    for (const raw of rawAccounts) {
      const hit = d.accounts.find((a) => a.accountId && (a.accountId === raw || raw.includes(a.accountId) || a.accountId.includes(raw))) ?? d.accounts.find((a) => a.label === raw);
      if (hit) m[raw] = hit.id;
    }
    setAccountMap((prev) => ({ ...m, ...prev }));
  }, [rawAccounts, d.accounts]);

  const preview = useMemo(() => {
    if (!file) return null;
    const conv = convertRows(file.rows, { preset, mapping, timezone: tz, dateOrder, defaultAccountId: defaultAcc || null, accountMap });
    const existing = d.trades;
    const batch: Trade[] = [];
    const items = conv.rows.map((r) => {
      if (!r.input.accountId) return { r, error: `Kein Account für „${r.rawAccount || '(leer)'}“` };
      try {
        const acc = d.accountById.get(r.input.accountId);
        const t = buildTrade({ ...r.input, accountId: r.input.accountId }, d.instruments, acc ? d.firmById.get(acc.firmId) : null);
        const dup = isDuplicate(t, existing) || isDuplicate(t, batch);
        if (!dup) batch.push(t);
        return { r, t, dup };
      } catch (e) {
        return { r, error: (e as Error).message };
      }
    });
    return { conv, items, newTrades: batch };
  }, [file, preset, mapping, tz, dateOrder, defaultAcc, accountMap, d]);

  const fields = preset.mode === 'fills' ? FILL_FIELDS : TRADE_FIELDS;

  const doImport = async () => {
    if (!preview) return;
    await setMeta(META_KEYS.mapping(presetId), { mapping, tz, dateOrder });
    await db.trades.bulkAdd(preview.newTrades);
    const clusters = detectCopierClusters([...d.trades, ...preview.newTrades]);
    setResult(`${preview.newTrades.length} Trades importiert, ${preview.items.filter((i) => i.dup).length} Duplikate übersprungen. ${clusters.length ? `${clusters.length} mögliche Copier-Cluster erkannt.` : ''}`);
    setFile(null);
  };

  return (
    <div>
      <PageHeader title="Trade-Import" sub="CSV mit Spalten-Mapping · Fills werden per FIFO zu Round-Trips zusammengeführt · Mapping wird pro Preset/Plattform gespeichert" />
      {result && (
        <div className="card mb-4 border-pos/50 p-3 text-sm text-pos">
          {result} <Link to="/copier" className="underline">Copier-Vorschläge</Link> · <Link to="/hedges" className="underline">Hedge-Vorschläge</Link> · <Link to="/trades" className="underline">Journal</Link>
        </div>
      )}
      <Card title="1. Quelle">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Field label="Preset">
            <Select value={presetId} onChange={(e) => setPresetId(e.target.value)} options={PRESETS.map((p) => ({ value: p.id, label: p.label }))} />
          </Field>
          <Field label="CSV-Datei">
            <input
              type="file"
              accept=".csv,text/csv,.txt"
              className="inp"
              onChange={async (e) => {
                const fl = e.target.files?.[0];
                if (!fl) return;
                const { headers, rows } = parseCsv(await fl.text());
                e.target.value = '';
                setResult('');
                setFile({ name: fl.name, headers, rows });
              }}
            />
          </Field>
          <Field label="Standard-Account" hint="für Zeilen ohne/unbekannte Account-Spalte">
            <Select value={defaultAcc} onChange={(e) => setDefaultAcc(e.target.value)} options={[{ value: '', label: '–' }, ...d.openAccounts.map((a) => ({ value: a.id, label: `${accountOption(a)} (${a.accountId})` }))]} />
          </Field>
        </div>
      </Card>

      {file && (
        <>
          <Card title={`2. Spalten-Mapping – ${file.name} (${file.rows.length} Zeilen)`} className="mt-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
              {fields.map((fd) => (
                <Field key={fd.key} label={fd.label}>
                  <Select value={mapping[fd.key] ?? ''} onChange={(e) => setMapping({ ...mapping, [fd.key]: e.target.value || undefined })} options={[{ value: '', label: '–' }, ...file.headers.map((h) => ({ value: h, label: h }))]} />
                </Field>
              ))}
              <Field label="Zeitzone (Zeiten ohne Offset)">
                <Select value={tz} onChange={(e) => setTz(e.target.value)} options={TZS.map((z) => ({ value: z, label: z }))} />
              </Field>
              <Field label="Datumsformat">
                <Select value={dateOrder} onChange={(e) => setDateOrder(e.target.value as 'MDY' | 'DMY')} options={[{ value: 'MDY', label: 'MM/DD/YYYY' }, { value: 'DMY', label: 'DD/MM/YYYY' }]} />
              </Field>
            </div>
            {preset.mode === 'trades' && <p className="mt-2 text-xs text-muted">Entweder Richtung + Entry/Exit oder Buy/Sell-Preis + Buy/Sell-Zeit (Richtung wird aus der Reihenfolge abgeleitet). Ein importierter PnL hat Vorrang; Abweichungen &gt; $1 werden markiert.</p>}
          </Card>

          {rawAccounts.length > 0 && (
            <Card title="3. Account-Zuordnung" className="mt-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {rawAccounts.map((raw) => (
                  <Field key={raw} label={raw}>
                    <Select value={accountMap[raw] ?? ''} onChange={(e) => setAccountMap({ ...accountMap, [raw]: e.target.value })} options={[{ value: '', label: '– Standard-Account –' }, ...d.openAccounts.map((a) => ({ value: a.id, label: accountOption(a) }))]} />
                  </Field>
                ))}
              </div>
            </Card>
          )}

          {preview && (
            <Card
              title={`4. Vorschau: ${preview.newTrades.length} neu · ${preview.items.filter((i) => i.dup).length} Duplikate · ${preview.items.filter((i) => i.error).length + preview.conv.errors.length} Fehler`}
              className="mt-4"
              actions={<button className="btn btn-primary" disabled={!preview.newTrades.length} onClick={doImport}>{preview.newTrades.length} Trades importieren</button>}
              bodyClass="p-0"
            >
              {(preview.conv.errors.length > 0 || preview.conv.openPositions.length > 0) && (
                <div className="max-h-32 overflow-auto border-b border-line p-3 text-xs">
                  {preview.conv.errors.map((e) => <div key={e} className="text-neg">{e}</div>)}
                  {preview.conv.openPositions.map((e) => <div key={e} className="text-warn">{e}</div>)}
                </div>
              )}
              <div className="max-h-[55vh] overflow-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Status</th><th>Account</th><th>Kontrakt</th><th>Richtung</th><th className="text-right">Kontr.</th><th>Entry (Berlin)</th><th className="text-right">Entry</th><th className="text-right">Exit</th><th className="text-right">Brutto</th><th className="text-right">Netto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.items.slice(0, 500).map((it, i) => (
                      <tr key={i}>
                        <td>{it.error ? <Badge tone="neg" title={it.error}>Fehler</Badge> : it.dup ? <Badge>Duplikat</Badge> : it.t?.flagged ? <Badge tone="warn" title={`berechnet ${money(it.t.calcGrossPnl)}`}>⚑ neu</Badge> : <Badge tone="pos">neu</Badge>}</td>
                        <td className="text-xs">{it.error ?? d.accountById.get(it.t!.accountId)?.label}</td>
                        <td className="font-mono text-xs">{it.r.input.contract}</td>
                        <td>{it.r.input.direction}</td>
                        <td className="num text-right">{it.r.input.contracts}</td>
                        <td className="num text-xs">{formatBerlin(it.r.input.entryTime, true)}</td>
                        <td className="num text-right">{it.r.input.entryPrice}</td>
                        <td className="num text-right">{it.r.input.exitPrice}</td>
                        <td className="num text-right">{it.t ? money(it.t.grossPnl) : ''}</td>
                        <td className={`num text-right ${it.t && it.t.netPnl >= 0 ? 'text-pos' : 'text-neg'}`}>{it.t ? money(it.t.netPnl) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
      <Card title="Hinweise zu den Presets" className="mt-4">
        <ul className="list-inside list-disc space-y-1 text-sm text-muted">
          <li><b>Tradovate Performance</b>: Account → Reports → Performance → CSV. Zeiten in der Zeitzone deines Tradovate-Profils (Standard hier: Berlin).</li>
          <li><b>Tradovate Orders/Fills</b>: Orders- oder Fills-Tab exportieren; nur Status „Filled“. Teil-Fills und Scale-in/out werden per FIFO zu Round-Trips zusammengeführt, offene Rest-Positionen werden angezeigt und nicht importiert.</li>
          <li><b>Rithmic R|Trader Pro</b>: Order History → Export. Zeitzone der R|Trader-Einstellung wählen (Standard Chicago).</li>
          <li><b>NinjaTrader</b>: Trade Performance → Trades → Rechtsklick → Export (CSV). Instrument „NQ 12-26“ wird automatisch gemappt.</li>
          <li><b>ProjectX/TopstepX</b>: Trades-Export; ISO-Zeiten mit Offset werden direkt übernommen. Kontrakt-IDs wie CON.F.US.MNQ.Z26 werden erkannt.</li>
          <li>Commission: wenn keine Spalte gemappt ist, wird der Satz der Firma (pro Kontrakt pro Seite × 2) verwendet.</li>
        </ul>
      </Card>
    </div>
  );
}
