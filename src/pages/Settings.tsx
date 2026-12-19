import { useState } from 'react';
import { useData } from '../state/data';
import { useSettings, updateSettings } from '../state/settings';
import { useVault } from '../state/vault';
import { Card, Field, Input, NumInput, PageHeader, Select } from '../components/ui';
import { db } from '../db/db';
import { exportBackupString, isEncryptedBackup, parseBackup, restoreBackup } from '../db/backup';
import { clearAllData } from '../db/repo';
import { loadDemoData } from '../db/demo';
import { downloadText } from '../lib/download';
import { formatBerlin, todayBerlin } from '../lib/calc/time';
import { ProfilesCard } from '../components/ProfilesCard';

export default function SettingsPage() {
  const d = useData();
  const s = useSettings();
  const vault = useVault();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [encrypt, setEncrypt] = useState(false);
  const [exportPw, setExportPw] = useState('');
  const [pwOld, setPwOld] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwNew2, setPwNew2] = useState('');
  const [restoreFile, setRestoreFile] = useState<{ name: string; text: string; encrypted: boolean } | null>(null);
  const [restorePw, setRestorePw] = useState('');
  const [mode, setMode] = useState<'merge' | 'overwrite'>('merge');
  const [fxMonth, setFxMonth] = useState(todayBerlin().slice(0, 7));
  const [fxRate, setFxRate] = useState<number | null>(null);
  const [theme, setTheme] = useState(localStorage.getItem('pl-theme') ?? 'dark');

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Einstellungen" />
      {msg && <div className={`card mb-4 p-3 text-sm ${msg.ok ? 'border-pos/50 text-pos' : 'border-neg/50 text-neg'}`}>{msg.text}</div>}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ProfilesCard />
        <Card title="Sicherheit">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Auto-Lock nach (Minuten)">
              <NumInput value={s.autoLockMinutes} onChange={(v) => v && v > 0 && updateSettings({ autoLockMinutes: v })} />
            </Field>
            <Field label="Zwischenablage leeren nach (Sek.)">
              <NumInput value={s.clipboardClearSeconds} onChange={(v) => v && v > 0 && updateSettings({ clipboardClearSeconds: v })} />
            </Field>
          </div>
          <h4 className="mb-2 mt-5 text-sm font-semibold">Master-Passwort ändern</h4>
          <p className="mb-2 text-xs text-muted">Alle Zugangsdaten werden mit dem neuen Schlüssel neu verschlüsselt. Ältere Backups bleiben mit dem alten Passwort verschlüsselt.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input type="password" placeholder="Aktuelles Passwort" value={pwOld} onChange={(e) => setPwOld(e.target.value)} />
            <Input type="password" placeholder="Neues Passwort (≥ 8)" value={pwNew} onChange={(e) => setPwNew(e.target.value)} />
            <Input type="password" placeholder="Wiederholen" value={pwNew2} onChange={(e) => setPwNew2(e.target.value)} />
          </div>
          <button
            className="btn btn-primary mt-2"
            disabled={busy || !pwOld || pwNew.length < 8 || pwNew !== pwNew2}
            onClick={() =>
              run(async () => {
                if (!(await vault.changePassword(pwOld, pwNew))) throw new Error('Aktuelles Passwort falsch.');
                setPwOld('');
                setPwNew('');
                setPwNew2('');
                return `Master-Passwort geändert, ${await db.credentials.count()} Credential-Einträge neu verschlüsselt.`;
              })
            }
          >
            Passwort ändern
          </button>
          <h4 className="mb-2 mt-5 text-sm font-semibold">Darstellung</h4>
          <Select
            className="!w-48"
            value={theme}
            onChange={(e) => {
              setTheme(e.target.value);
              localStorage.setItem('pl-theme', e.target.value);
              document.documentElement.classList.toggle('light', e.target.value === 'light');
            }}
            options={[{ value: 'dark', label: 'Dark (Standard)' }, { value: 'light', label: 'Light' }]}
          />
        </Card>

        <Card title="Backup & Restore">
          <p className="mb-2 text-sm text-muted">Letztes Backup: {s.lastBackupAt ? formatBerlin(s.lastBackupAt) : 'nie'}. Der Export enthält die komplette DB; Zugangsdaten bleiben verschlüsselt.</p>
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={encrypt} onChange={(e) => setEncrypt(e.target.checked)} /> Ganze Datei zusätzlich mit dem Master-Passwort verschlüsseln
          </label>
          {encrypt && <Input type="password" className="mb-2" placeholder="Master-Passwort bestätigen" value={exportPw} onChange={(e) => setExportPw(e.target.value)} />}
          <button
            className="btn btn-primary"
            disabled={busy || (encrypt && !exportPw)}
            onClick={() =>
              run(async () => {
                if (encrypt && !(await vault.verifyPassword(exportPw))) throw new Error('Master-Passwort falsch.');
                const text = await exportBackupString(encrypt ? exportPw : undefined);
                downloadText(`prop-ledger-backup-${todayBerlin()}${encrypt ? '.enc' : ''}.json`, text, 'application/json');
                await updateSettings({ lastBackupAt: new Date().toISOString() });
                setExportPw('');
                return 'Backup exportiert.';
              })
            }
          >
            Backup exportieren (JSON)
          </button>

          <h4 className="mb-2 mt-5 text-sm font-semibold">Restore</h4>
          <input
            type="file"
            accept=".json,application/json"
            className="inp mb-2"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const text = await f.text();
              e.target.value = '';
              let encrypted = false;
              try {
                encrypted = isEncryptedBackup(JSON.parse(text));
              } catch {
                setMsg({ ok: false, text: 'Keine gültige JSON-Datei.' });
                return;
              }
              setRestoreFile({ name: f.name, text, encrypted });
            }}
          />
          {restoreFile && (
            <div className="space-y-2">
              {restoreFile.encrypted && <Input type="password" placeholder="Passwort des Backups" value={restorePw} onChange={(e) => setRestorePw(e.target.value)} />}
              <Select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'merge' | 'overwrite')}
                options={[
                  { value: 'merge', label: 'Merge – Datensätze per ID einfügen/aktualisieren' },
                  { value: 'overwrite', label: 'Overwrite – alles ersetzen (inkl. Master-Passwort des Backups)' }
                ]}
              />
              <button
                className={`btn ${mode === 'overwrite' ? 'btn-danger' : 'btn-primary'}`}
                disabled={busy || (restoreFile.encrypted && !restorePw)}
                onClick={() =>
                  run(async () => {
                    if (mode === 'overwrite' && !confirm('Alle aktuellen Daten werden ersetzt. Fortfahren?')) return 'Abgebrochen.';
                    const file = await parseBackup(restoreFile.text, restorePw || undefined).catch((e) => {
                      throw new Error(e instanceof SyntaxError ? 'Datei beschädigt' : e.name === 'OperationError' ? 'Falsches Backup-Passwort' : e.message);
                    });
                    const r = await restoreBackup(file, mode);
                    setRestoreFile(null);
                    setRestorePw('');
                    if (mode === 'overwrite') {
                      await vault.refresh();
                      return 'Restore abgeschlossen. Bitte mit dem Master-Passwort des Backups entsperren.';
                    }
                    return `Merge abgeschlossen (${Object.values(file.tables).reduce((a, t) => a + (t?.length ?? 0), 0)} Datensätze).${r.credentialsSkipped ? ' Zugangsdaten übersprungen: Backup nutzt einen anderen Master-Schlüssel (Overwrite verwenden).' : ''}`;
                  })
                }
              >
                {mode === 'overwrite' ? 'Überschreiben' : 'Zusammenführen'}
              </button>
            </div>
          )}
        </Card>

        <Card title="EUR-Kurse (pro Monat, EUR je 1 USD)">
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Field label="Monat"><Input type="month" value={fxMonth} onChange={(e) => setFxMonth(e.target.value)} /></Field>
            <Field label="EUR/USD"><NumInput value={fxRate} placeholder="0.92" onChange={setFxRate} /></Field>
            <button className="btn btn-primary" disabled={!fxMonth || !fxRate} onClick={async () => { await db.fxRates.put({ month: fxMonth, usdEur: fxRate! }); setFxRate(null); }}>Speichern</button>
          </div>
          <div className="max-h-64 overflow-auto">
            <table className="tbl">
              <thead><tr><th>Monat</th><th className="text-right">EUR je USD</th><th className="text-right">USD je EUR</th><th /></tr></thead>
              <tbody>
                {[...d.fxRates].reverse().map((r) => (
                  <tr key={r.month}>
                    <td>{r.month}</td>
                    <td className="num text-right">{r.usdEur}</td>
                    <td className="num text-right">{(1 / r.usdEur).toFixed(4)}</td>
                    <td><button className="text-xs text-muted hover:text-neg" onClick={() => db.fxRates.delete(r.month)}>löschen</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">Ohne Kurs für einen Monat wird der letzte frühere Kurs verwendet. Cashflows können einen manuellen EUR-Betrag haben, der Vorrang hat.</p>
        </Card>

        <Card title="Daten">
          <p className="mb-3 text-sm text-muted">
            {d.persons.length} Kunden · {d.firms.length} Firmen · {d.accounts.length} Accounts · {d.trades.length} Trades · {d.cashflows.length} Cashflows · {d.hedgeEntries.length} Hedge-Buchungen · {d.copierGroups.length} Copier-Gruppen
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (d.accounts.length && !confirm('Demo-Daten ersetzen alle vorhandenen Daten. Fortfahren?')) return 'Abgebrochen.';
                  await loadDemoData();
                  return 'Demo-Daten geladen: 3 Personen, 4 Firmen, 10 Accounts, 120 Trades, 1 Copier-Gruppe, 2 Hedge-Gruppen.';
                })
              }
            >
              Demo-Daten laden
            </button>
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (!confirm('ALLE Daten löschen (Firmen, Accounts, Trades, Cashflows, Zugangsdaten, Kurse)? Das Master-Passwort bleibt.')) return 'Abgebrochen.';
                  if (prompt('Zur Bestätigung LÖSCHEN eintippen') !== 'LÖSCHEN') return 'Abgebrochen.';
                  await clearAllData();
                  return 'Alle Daten gelöscht.';
                })
              }
            >
              Alle Daten löschen
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
