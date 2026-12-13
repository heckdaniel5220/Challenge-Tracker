import { useEffect, useMemo, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';
import { money, pnlClass, type Ccy } from '../lib/format';

export function Card({ title, actions, children, className = '', bodyClass = 'p-4' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {sub && <div className="mt-0.5 text-sm text-muted">{sub}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

export function Field({ label, children, className = '', hint }: { label: string; children: ReactNode; className?: string; hint?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`inp ${props.className ?? ''}`} />;
}

/** Numeric input bound to number | null. */
export function NumInput({ value, onChange, ...rest }: { value: number | null | undefined; onChange: (v: number | null) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value === null || value === undefined ? '' : String(value));
  useEffect(() => {
    const cur = text.trim() === '' ? null : Number(text.replace(',', '.'));
    if (cur !== value) setText(value === null || value === undefined ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      inputMode="decimal"
      {...rest}
      className={`inp num ${rest.className ?? ''}`}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const s = e.target.value.trim().replace(',', '.');
        if (s === '') onChange(null);
        else if (Number.isFinite(Number(s))) onChange(Number(s));
      }}
    />
  );
}

export function Select({ options, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={`inp ${props.className ?? ''}`}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function MultiSelect({ options, value, onChange, placeholder }: { options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const label = value.length === 0 ? placeholder : value.length === 1 ? options.find((o) => o.value === value[0])?.label ?? value[0] : `${placeholder}: ${value.length}`;
  return (
    <div className="relative">
      <button type="button" className={`inp flex items-center justify-between gap-2 text-left ${value.length ? 'border-accent/70' : ''}`} onClick={() => setOpen(!open)}>
        <span className={`truncate ${value.length ? '' : 'text-muted'}`}>{label}</span>
        <span className="text-muted">▾</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute z-30 mt-1 max-h-72 min-w-full overflow-auto rounded-md border border-line bg-panel p-1 shadow-xl">
            {options.length === 0 && <div className="px-2 py-1 text-xs text-muted">keine Optionen</div>}
            {options.map((o) => (
              <label key={o.value} className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded px-2 py-1 text-sm hover:bg-panel2">
                <input type="checkbox" checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((x) => x !== o.value))} />
                {o.label}
              </label>
            ))}
            {value.length > 0 && (
              <button className="mt-1 w-full rounded px-2 py-1 text-left text-xs text-muted hover:bg-panel2" onClick={() => onChange([])}>
                zurücksetzen
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean | 'xl' }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  const w = wide === 'xl' ? 'max-w-6xl' : wide ? 'max-w-4xl' : 'max-w-lg';
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-2 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`card my-4 w-full ${w} shadow-2xl`}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h3 className="font-semibold">{title}</h3>
          <button className="text-muted hover:text-fg" onClick={onClose} aria-label="Schließen">
            ✕
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Money({ v, ccy = 'USD', colored = false, digits = 2, className = '' }: { v: number | null | undefined; ccy?: Ccy; colored?: boolean; digits?: number; className?: string }) {
  return <span className={`num ${colored ? pnlClass(v) : ''} ${className}`}>{money(v, ccy, digits)}</span>;
}

export function Badge({ children, tone = 'default', title }: { children: ReactNode; tone?: 'default' | 'pos' | 'neg' | 'warn' | 'accent'; title?: string }) {
  const map = {
    default: 'border-line bg-panel2 text-muted',
    pos: 'border-pos/40 bg-pos/10 text-pos',
    neg: 'border-neg/40 bg-neg/10 text-neg',
    warn: 'border-warn/40 bg-warn/10 text-warn',
    accent: 'border-accent/40 bg-accent/10 text-accent'
  };
  return (
    <span title={title} className={`inline-flex items-center whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium ${map[tone]}`}>
      {children}
    </span>
  );
}

export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'pos' | 'neg' | 'warn' }) {
  const c = tone === 'pos' ? 'text-pos' : tone === 'neg' ? 'text-neg' : tone === 'warn' ? 'text-warn' : '';
  return (
    <div className="card px-4 py-3">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={`num mt-1 text-xl font-semibold ${c}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-10 text-center text-sm text-muted">{children}</div>;
}

export function Progress({ value, tone = 'accent' }: { value: number | null; tone?: 'accent' | 'pos' | 'neg' | 'warn' }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const bg = { accent: 'bg-accent', pos: 'bg-pos', neg: 'bg-neg', warn: 'bg-warn' }[tone];
  return (
    <div className="h-1.5 w-full min-w-[60px] overflow-hidden rounded bg-panel2">
      <div className={`h-full ${bg}`} style={{ width: `${v}%` }} />
    </div>
  );
}

export interface Column<T> {
  key: string;
  label: ReactNode;
  render: (row: T) => ReactNode;
  sort?: (row: T) => number | string | null | undefined;
  className?: string;
  align?: 'right' | 'left' | 'center';
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  initialSort,
  empty = 'Keine Einträge',
  onRowClick,
  maxHeight,
  rowClass,
  pageSize
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  empty?: ReactNode;
  onRowClick?: (r: T) => void;
  maxHeight?: string;
  rowClass?: (r: T) => string;
  pageSize?: number;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [limit, setLimit] = useState(pageSize ?? Infinity);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return rows;
    const s = col.sort;
    return [...rows].sort((a, b) => {
      const va = s(a),
        vb = s(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      const r = va < vb ? -1 : 1;
      return sort.dir === 'asc' ? r : -r;
    });
  }, [rows, sort, columns]);
  const visible = sorted.slice(0, limit);
  return (
    <div className="overflow-auto" style={{ maxHeight }}>
      <table className="tbl">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`${c.sort ? 'cursor-pointer select-none hover:text-fg' : ''} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''} ${c.className ?? ''}`}
                onClick={() => c.sort && setSort(sort?.key === c.key ? { key: c.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'desc' })}
              >
                {c.label}
                {sort?.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((r) => (
            <tr key={rowKey(r)} className={`${onRowClick ? 'cursor-pointer' : ''} ${rowClass?.(r) ?? ''}`} onClick={() => onRowClick?.(r)}>
              {columns.map((c) => (
                <td key={c.key} className={`${c.align === 'right' ? 'num text-right' : c.align === 'center' ? 'text-center' : ''} ${c.className ?? ''}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <Empty>{empty}</Empty>}
      {sorted.length > limit && (
        <div className="p-2 text-center">
          <button className="btn btn-sm" onClick={() => setLimit(limit + (pageSize ?? 100))}>
            Mehr anzeigen ({sorted.length - limit} weitere)
          </button>
        </div>
      )}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mb-3 flex flex-wrap gap-1 border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.value}
          className={`-mb-px border-b-2 px-3 py-2 text-sm ${value === t.value ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    const parts = text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length) onChange(Array.from(new Set([...value, ...parts])));
    setText('');
  };
  return (
    <div className="inp flex flex-wrap items-center gap-1 py-1">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded bg-accent/15 px-1.5 py-0.5 text-xs text-accent">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))}>
            ×
          </button>
        </span>
      ))}
      <input
        className="min-w-[80px] flex-1 bg-transparent text-sm outline-none"
        value={text}
        placeholder="Tag + Enter"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

export async function confirmDialog(msg: string): Promise<boolean> {
  return window.confirm(msg);
}

export const statusTone = (s: string): 'pos' | 'neg' | 'warn' | 'accent' | 'default' =>
  s === 'active' ? 'accent' : s === 'passed' || s === 'funded' || s === 'paidout' ? 'pos' : s === 'failed' || s === 'violation' ? 'neg' : 'default';
