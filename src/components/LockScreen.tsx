import { useState } from 'react';
import { useVault } from '../state/vault';
import { Wordmark } from './Logo';

export function LockScreen() {
  const v = useVault();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const setup = v.status === 'setup';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (setup) {
      if (pw.length < 8) return setErr('Mindestens 8 Zeichen.');
      if (pw !== pw2) return setErr('Passwörter stimmen nicht überein.');
    }
    setBusy(true);
    try {
      if (setup) await v.setup(pw);
      else if (!(await v.unlock(pw))) setErr('Falsches Master-Passwort.');
    } finally {
      setBusy(false);
      setPw('');
      setPw2('');
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <div className="mb-8">
          <Wordmark />
          <div className="mt-8 text-[26px] font-semibold leading-none tracking-[-0.03em]">{setup ? 'Master-Passwort festlegen' : 'Gesperrt'}</div>
          <div className="mt-2 text-[13px] text-muted">{setup ? 'Einmalig für diesen Browser.' : 'Master-Passwort eingeben, um fortzufahren.'}</div>
        </div>
        {setup && (
          <p className="mb-4 text-xs text-muted">
            Das Master-Passwort verschlüsselt alle Zugangsdaten (PBKDF2-SHA256, 600.000 Iterationen, AES-GCM-256). Es wird nirgends gespeichert und kann nicht
            wiederhergestellt werden.
          </p>
        )}
        <label className="lbl">Master-Passwort</label>
        <input className="inp mb-3" type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={setup ? 'new-password' : 'current-password'} />
        {setup && (
          <>
            <label className="lbl">Wiederholen</label>
            <input className="inp mb-3" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </>
        )}
        {err && <div className="mb-3 text-sm text-neg">{err}</div>}
        <button className="btn btn-primary w-full" disabled={busy || !pw}>
          {busy ? 'Schlüssel wird abgeleitet …' : setup ? 'Anlegen & entsperren' : 'Entsperren'}
        </button>
      </form>
    </div>
  );
}
