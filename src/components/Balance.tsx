import { money0 } from '../lib/format';

/** Settlement balance: > 0 client owes me, < 0 I owe the client. */
export function Balance({ v, long = false }: { v: number | null | undefined; long?: boolean }) {
  if (v === null || v === undefined) return <span className="text-muted">–</span>;
  if (Math.abs(v) < 0.5) return <span className="num text-muted">ausgeglichen</span>;
  const owesMe = v > 0;
  return (
    <span className={`num ${owesMe ? 'text-pos' : 'text-warn'}`}>
      {owesMe ? '+' : '−'}
      {money0(Math.abs(v))}
      {long && <span className="ml-1.5 font-sans text-[12px] text-muted">{owesMe ? 'Kunde schuldet dir' : 'du schuldest Kunde'}</span>}
    </span>
  );
}
