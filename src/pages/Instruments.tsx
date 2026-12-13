import { useState } from 'react';
import { useData } from '../state/data';
import { Card, NumInput, PageHeader, Input, Select } from '../components/ui';
import { db } from '../db/db';
import type { Instrument, InstrumentCategory } from '../db/types';
import { DEFAULT_INSTRUMENTS, parseContract } from '../lib/calc/instruments';

const CATS: InstrumentCategory[] = ['Index', 'Energie', 'Metall', 'Zinsen', 'Währung', 'Agrar'];
const blank: Instrument = { root: '', name: '', exchange: 'CME', tickSize: 0.25, tickValue: 12.5, pointValue: 50, category: 'Index', family: '' };

export default function InstrumentsPage() {
  const d = useData();
  const [n, setN] = useState<Instrument>(blank);
  const [test, setTest] = useState('MNQZ26');
  const save = (i: Instrument) => db.instruments.put(i);
  const parsed = parseContract(test, d.instruments.map((i) => i.root));
  return (
    <div>
      <PageHeader
        title="Instrumente"
        sub="Kontrakt-Stammdaten (Futures). Kontraktmonate wie NQH27 werden automatisch auf das Root-Symbol gemappt."
        actions={<button className="btn" onClick={async () => { if (confirm('Standard-Instrumente wiederherstellen (überschreibt gleichnamige)?')) await db.instruments.bulkPut(DEFAULT_INSTRUMENTS); }}>Standardwerte</button>}
      />
      <Card className="mb-4" title="Mapping testen">
        <div className="flex flex-wrap items-center gap-3">
          <Input className="!w-48 font-mono" value={test} onChange={(e) => setTest(e.target.value)} />
          <span className="text-sm">
            → Root <b>{parsed.root || '–'}</b>
            {parsed.month ? ` · Monat ${parsed.month}/${parsed.year}` : ''} {d.instrumentByRoot.has(parsed.root) ? '✓' : <span className="text-neg">unbekannt</span>}
          </span>
        </div>
      </Card>
      <Card bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Root</th><th>Name</th><th>Exchange</th><th>Kategorie</th><th>Familie (Mini/Micro)</th><th className="text-right">Tick Size</th><th className="text-right">Tick Value $</th><th className="text-right">Point Value $</th><th /></tr></thead>
            <tbody>
              {[...d.instruments].sort((a, b) => a.family.localeCompare(b.family) || b.pointValue - a.pointValue).map((i) => (
                <tr key={i.root}>
                  <td className="font-mono font-semibold">{i.root}</td>
                  <td><Input value={i.name} onChange={(e) => save({ ...i, name: e.target.value })} /></td>
                  <td><Input className="!w-24" value={i.exchange} onChange={(e) => save({ ...i, exchange: e.target.value })} /></td>
                  <td><Select className="!w-28" value={i.category} onChange={(e) => save({ ...i, category: e.target.value as InstrumentCategory })} options={CATS.map((c) => ({ value: c, label: c }))} /></td>
                  <td><Input className="!w-20" value={i.family} onChange={(e) => save({ ...i, family: e.target.value.toUpperCase() })} /></td>
                  <td><NumInput className="!w-24 text-right" value={i.tickSize} onChange={(v) => v && save({ ...i, tickSize: v })} /></td>
                  <td><NumInput className="!w-24 text-right" value={i.tickValue} onChange={(v) => v && save({ ...i, tickValue: v })} /></td>
                  <td><NumInput className="!w-24 text-right" value={i.pointValue} onChange={(v) => v && save({ ...i, pointValue: v })} /></td>
                  <td>
                    <button className="text-xs text-muted hover:text-neg" onClick={async () => { const used = d.trades.some((t) => t.rootSymbol === i.root); if (used) return alert('Instrument wird von Trades verwendet.'); if (confirm(`${i.root} löschen?`)) await db.instruments.delete(i.root); }}>löschen</button>
                  </td>
                </tr>
              ))}
              <tr className="bg-panel2/40">
                <td><Input className="!w-20 font-mono" placeholder="ZN" value={n.root} onChange={(e) => setN({ ...n, root: e.target.value.toUpperCase(), family: n.family || e.target.value.toUpperCase() })} /></td>
                <td><Input placeholder="Name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></td>
                <td><Input className="!w-24" value={n.exchange} onChange={(e) => setN({ ...n, exchange: e.target.value })} /></td>
                <td><Select className="!w-28" value={n.category} onChange={(e) => setN({ ...n, category: e.target.value as InstrumentCategory })} options={CATS.map((c) => ({ value: c, label: c }))} /></td>
                <td><Input className="!w-20" value={n.family} onChange={(e) => setN({ ...n, family: e.target.value.toUpperCase() })} /></td>
                <td><NumInput className="!w-24 text-right" value={n.tickSize} onChange={(v) => setN({ ...n, tickSize: v ?? 0 })} /></td>
                <td><NumInput className="!w-24 text-right" value={n.tickValue} onChange={(v) => setN({ ...n, tickValue: v ?? 0 })} /></td>
                <td><NumInput className="!w-24 text-right" value={n.pointValue} onChange={(v) => setN({ ...n, pointValue: v ?? 0 })} /></td>
                <td>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={!n.root || !n.tickSize || !n.pointValue}
                    onClick={async () => {
                      if (d.instrumentByRoot.has(n.root)) return alert('Root existiert bereits');
                      await db.instruments.add({ ...n, family: n.family || n.root });
                      setN(blank);
                    }}
                  >
                    + Hinzufügen
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-3 text-xs text-muted">Hinweis: Änderungen an Point Value wirken auf neu berechnete Trades. Bestehende Trades behalten ihre gespeicherten PnL-Werte (beim Bearbeiten wird neu berechnet).</p>
    </div>
  );
}
