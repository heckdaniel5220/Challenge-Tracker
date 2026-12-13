import { useEffect, useRef, useState } from 'react';
import type { CredentialFields } from '../db/types';
import { loadCredential, saveCredential } from '../db/repo';
import { useVault } from '../state/vault';
import { useSettings } from '../state/settings';
import { Card, Field, Input } from './ui';

const FIELDS: { key: keyof CredentialFields; label: string; secret?: boolean; url?: boolean }[] = [
  { key: 'platformLogin', label: 'Plattform-Login' },
  { key: 'platformPassword', label: 'Plattform-Passwort', secret: true },
  { key: 'rithmicUser', label: 'Rithmic-User' },
  { key: 'rithmicPassword', label: 'Rithmic-Passwort', secret: true },
  { key: 'tradovateLogin', label: 'Tradovate-Login' },
  { key: 'dashboardUrl', label: 'Dashboard-URL', url: true },
  { key: 'dashboardEmail', label: 'Dashboard-E-Mail' },
  { key: 'dashboardPassword', label: 'Dashboard-Passwort', secret: true },
  { key: 'twoFactorNote', label: 'Notiz zur 2FA' }
];

let clipTimer: number | null = null;
async function copyWithClear(text: string, seconds: number, onCleared: () => void) {
  await navigator.clipboard.writeText(text);
  if (clipTimer) window.clearTimeout(clipTimer);
  clipTimer = window.setTimeout(async () => {
    try {
      // only clear if it still contains our value (best effort; reading may be denied)
      const cur = await navigator.clipboard.readText().catch(() => text);
      if (cur === text) await navigator.clipboard.writeText('');
    } catch {
      /* ignore */
    }
    onCleared();
  }, seconds * 1000);
}

function SecretRow({ label, value, secret, url, onChange, editing, clearSec }: { label: string; value: string; secret?: boolean; url?: boolean; onChange: (v: string) => void; editing: boolean; clearSec: number }) {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  if (editing)
    return (
      <Field label={label}>
        <Input type={secret && !show ? 'password' : 'text'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
      </Field>
    );
  return (
    <div>
      <span className="lbl">{label}</span>
      <div className="flex items-center gap-1">
        <div className="inp num flex-1 truncate">{value ? (secret && !show ? '••••••••••' : url ? <a className="text-accent underline" href={value} target="_blank" rel="noreferrer">{value}</a> : value) : <span className="text-muted">–</span>}</div>
        {secret && value && (
          <button className="btn btn-sm" onClick={() => setShow(!show)} title="Anzeigen">
            {show ? '🙈' : '👁'}
          </button>
        )}
        {value && (
          <button
            className="btn btn-sm"
            title="Kopieren"
            onClick={() =>
              copyWithClear(value, clearSec, () => setMsg('')).then(
                () => setMsg(`kopiert – wird nach ${clearSec}s geleert`),
                () => setMsg('Kopieren nicht erlaubt')
              )
            }
          >
            ⧉
          </button>
        )}
      </div>
      {msg && <div className="mt-0.5 text-[11px] text-pos">{msg}</div>}
    </div>
  );
}

export function CredentialsPanel({ accountId }: { accountId: string }) {
  const { key } = useVault();
  const settings = useSettings();
  const [data, setData] = useState<CredentialFields | null>(null);
  const [edit, setEdit] = useState<CredentialFields | null>(null);
  const [err, setErr] = useState('');
  const loaded = useRef('');
  useEffect(() => {
    if (!key || loaded.current === accountId) return;
    loaded.current = accountId;
    loadCredential(key, accountId)
      .then((d) => setData(d ?? {}))
      .catch(() => setErr('Entschlüsselung fehlgeschlagen (anderer Schlüssel?)'));
  }, [key, accountId]);
  if (!key) return null;
  const cur = edit ?? data ?? {};
  return (
    <Card
      title="Zugangsdaten 🔒"
      actions={
        edit ? (
          <>
            <button className="btn btn-sm" onClick={() => setEdit(null)}>
              Abbrechen
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => {
                await saveCredential(key, accountId, edit);
                setData(edit);
                setEdit(null);
              }}
            >
              Verschlüsselt speichern
            </button>
          </>
        ) : (
          <button className="btn btn-sm" onClick={() => setEdit({ ...(data ?? {}) })}>
            Bearbeiten
          </button>
        )
      }
    >
      {err && <div className="mb-2 text-sm text-neg">{err}</div>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {FIELDS.map((f) => (
          <SecretRow key={f.key} label={f.label} secret={f.secret} url={f.url} value={cur[f.key] ?? ''} editing={!!edit} clearSec={settings.clipboardClearSeconds} onChange={(v) => setEdit({ ...cur, [f.key]: v })} />
        ))}
      </div>
    </Card>
  );
}
