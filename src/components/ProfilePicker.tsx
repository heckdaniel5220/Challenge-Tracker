import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { activeProfileId, addProfile, listProfiles, PROFILE_COLORS, switchProfile } from '../lib/profiles';

export function ProfileDot({ color, size = 10 }: { color: string; size?: number }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color, boxShadow: `0 0 0 2px rgb(var(--bg)), 0 0 0 3px ${color}55` }} />;
}

/** Account list on the lock screen: pick a profile (reloads) or create a new one. */
export function ProfilePicker() {
  const profiles = listProfiles();
  const active = activeProfileId();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PROFILE_COLORS[profiles.length % PROFILE_COLORS.length]);
  const [err, setErr] = useState('');

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const p = addProfile(name, color);
      switchProfile(p.id);
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  return (
    <div className="mb-6">
      <div className="lbl">Zugang</div>
      <div className="space-y-1">
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`flex w-full items-center gap-2.5 rounded border px-3 py-2 text-left text-[13.5px] transition-colors ${p.id === active ? 'border-fg bg-panel2 text-fg' : 'border-line text-muted hover:border-muted hover:text-fg'}`}
            onClick={() => p.id !== active && switchProfile(p.id)}
          >
            <ProfileDot color={p.color} />
            <span className="flex-1 truncate">{p.name}</span>
            {p.id === active && <Check size={14} />}
          </button>
        ))}
      </div>
      {adding ? (
        <form onSubmit={create} className="mt-2 rounded border border-line p-3">
          <label className="lbl">Name des neuen Zugangs</label>
          <input className="inp mb-2" autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="z. B. Max" />
          <div className="mb-3 flex gap-1.5">
            {PROFILE_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Farbe ${c}`} onClick={() => setColor(c)} className={`h-6 w-6 rounded-full border-2 ${c === color ? 'border-fg' : 'border-transparent'}`} style={{ background: c }} />
            ))}
          </div>
          {err && <div className="mb-2 text-[12px] text-neg">{err}</div>}
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" disabled={!name.trim()}>Anlegen</button>
            <button type="button" className="btn" onClick={() => { setAdding(false); setErr(''); }}>Abbrechen</button>
          </div>
          <p className="mt-2 text-[11.5px] text-muted">Eigene, leere Datenbank mit eigenem Master-Passwort. Danach legst du das Passwort fest.</p>
        </form>
      ) : (
        <button type="button" className="mt-2 flex w-full items-center gap-2 rounded border border-dashed border-line px-3 py-2 text-[13px] text-muted hover:border-muted hover:text-fg" onClick={() => setAdding(true)}>
          <Plus size={14} /> Neuer Zugang
        </button>
      )}
    </div>
  );
}

