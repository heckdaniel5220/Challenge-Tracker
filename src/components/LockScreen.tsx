import { useState } from 'react';
import { useVault } from '../state/vault';
import { Wordmark } from './Logo';
import { ProfilePicker } from './ProfilePicker';
import { activeProfile } from '../lib/profiles';

export function LockScreen() {
  const v = useVault();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const setup = v.status === 'setup';
  const profile = activeProfile();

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
      <div className="card w-full max-w-sm p-7">
        <div className="mb-6">
          <Wordmark />
        </div>
        <ProfilePicker />
        <form onSubmit={submit}>
        <div className="mb-5">
          <div className="text-[24px] font-semibold leading-tight tracking-[-0.03em]">{setup ? `„${profile.name}“ einrichten` : profile.name}</div>
          <div className="mt-1.5 text-[13px] text-muted">{setup ? 'Master-Passwort für diesen Zugang festlegen.' : 'Gesperrt. Master-Passwort eingeben.'}</div>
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
    </div>
  );
}
