import { useState } from 'react';
import { ArrowLeftRight, Pencil, Trash2 } from 'lucide-react';
import { Card, Modal } from './ui';
import { ProfileDot } from './ProfilePicker';
import { activeProfileId, addProfile, listProfiles, PROFILE_COLORS, switchProfile, updateProfile, type Profile } from '../lib/profiles';
import { deleteProfile, profileHasPassword, verifyProfilePassword } from '../db/profileOps';

/** Settings card: manage local access profiles (each with its own database and master password). */
export function ProfilesCard() {
  const [profiles, setProfiles] = useState<Profile[]>(listProfiles);
  const active = activeProfileId();
  const [edit, setEdit] = useState<{ id: string; name: string; color: string } | null>(null);
  const [del, setDel] = useState<{ p: Profile; needsPw: boolean; pw: string; confirm: string; err: string; busy: boolean } | null>(null);
  const [newName, setNewName] = useState('');
  const [err, setErr] = useState('');
  const reload = () => setProfiles(listProfiles());

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const p = addProfile(newName);
      setNewName('');
      reload();
      if (confirm(`Zugang „${p.name}“ angelegt. Jetzt dorthin wechseln und das Master-Passwort festlegen?`)) switchProfile(p.id);
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  const saveEdit = () => {
    if (!edit) return;
    try {
      updateProfile(edit.id, { name: edit.name, color: edit.color });
      setEdit(null);
      reload();
      if (edit.id === active) window.dispatchEvent(new Event('pl-profile-changed'));
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  const startDelete = async (p: Profile) => setDel({ p, needsPw: await profileHasPassword(p.id), pw: '', confirm: '', err: '', busy: false });

  const doDelete = async () => {
    if (!del) return;
    if (del.confirm.trim() !== del.p.name) return setDel({ ...del, err: 'Name zur Bestätigung exakt eintippen.' });
    setDel({ ...del, busy: true, err: '' });
    if (del.needsPw && !(await verifyProfilePassword(del.p.id, del.pw))) return setDel({ ...del, busy: false, err: 'Falsches Master-Passwort dieses Zugangs.' });
    await deleteProfile(del.p.id);
    setDel(null);
    reload();
  };

  return (
    <Card title="Zugänge">
      <p className="mb-3 text-[12.5px] text-muted">
        Jeder Zugang hat eine eigene Datenbank und ein eigenes Master-Passwort. Gewechselt wird über den Sperrbildschirm oder hier.
      </p>
      <div className="space-y-1.5">
        {profiles.map((p) => (
          <div key={p.id} className="flex items-center gap-2.5 rounded border border-line px-3 py-2">
            {edit?.id === p.id ? (
              <>
                <div className="flex gap-1">
                  {PROFILE_COLORS.map((c) => (
                    <button key={c} aria-label={`Farbe ${c}`} onClick={() => setEdit({ ...edit, color: c })} className={`h-5 w-5 rounded-full border-2 ${c === edit.color ? 'border-fg' : 'border-transparent'}`} style={{ background: c }} />
                  ))}
                </div>
                <input className="inp h-8 flex-1" autoFocus value={edit.name} maxLength={40} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && saveEdit()} />
                <button className="btn btn-sm btn-primary" onClick={saveEdit}>OK</button>
                <button className="btn btn-sm" onClick={() => setEdit(null)}>×</button>
              </>
            ) : (
              <>
                <ProfileDot color={p.color} />
                <span className="flex-1 truncate text-[13.5px]">{p.name}</span>
                {p.id === active ? (
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-pos">aktiv</span>
                ) : (
                  <button className="btn btn-sm" onClick={() => switchProfile(p.id)} title="Zu diesem Zugang wechseln">
                    <ArrowLeftRight size={13} /> Wechseln
                  </button>
                )}
                <button className="btn btn-sm" onClick={() => setEdit({ id: p.id, name: p.name, color: p.color })} title="Umbenennen" aria-label="Umbenennen">
                  <Pencil size={13} />
                </button>
                <button className="btn btn-sm hover:text-neg disabled:opacity-30" onClick={() => void startDelete(p)} disabled={p.id === active} title={p.id === active ? 'Aktiven Zugang nicht löschbar – erst wechseln' : 'Zugang löschen'} aria-label="Zugang löschen">
                  <Trash2 size={13} />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      <form onSubmit={create} className="mt-3 flex gap-2">
        <input className="inp flex-1" placeholder="Name für neuen Zugang" value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} />
        <button className="btn btn-primary" disabled={!newName.trim()}>Anlegen</button>
      </form>
      {err && <div className="mt-2 text-[12px] text-neg">{err}</div>}

      {del && (
        <Modal
          title={`Zugang „${del.p.name}“ löschen`}
          onClose={() => setDel(null)}
          footer={
            <>
              <button className="btn" onClick={() => setDel(null)}>Abbrechen</button>
              <button className="btn border-neg/60 text-neg hover:bg-neg/10" onClick={() => void doDelete()} disabled={del.busy}>
                {del.busy ? 'Prüfe …' : 'Endgültig löschen'}
              </button>
            </>
          }
        >
          <p className="mb-3 text-[13px] text-muted">Löscht die komplette Datenbank dieses Zugangs (Accounts, Trades, Cashflows, Zugangsdaten). Nicht rückgängig zu machen, außer per Backup.</p>
          {del.needsPw && (
            <>
              <label className="lbl">Master-Passwort von „{del.p.name}“</label>
              <input className="inp mb-3" type="password" autoFocus value={del.pw} onChange={(e) => setDel({ ...del, pw: e.target.value })} />
            </>
          )}
          <label className="lbl">Zur Bestätigung Namen eintippen</label>
          <input className="inp" value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} placeholder={del.p.name} />
          {del.err && <div className="mt-2 text-[12px] text-neg">{del.err}</div>}
        </Modal>
      )}
    </Card>
  );
}
