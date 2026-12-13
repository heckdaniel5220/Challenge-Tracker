import { useMemo, useState } from 'react';
import { addDays, formatDateDe, weekdayOf } from '../lib/calc/time';
import { money, type Ccy } from '../lib/format';

/** GitHub-style calendar of daily PnL (Mon–Fri rows, weeks as columns). Diverging green/red with neutral gray at zero. */
export function CalendarHeatmap({ daily, ccy = 'USD' }: { daily: Map<string, number>; ccy?: Ccy }) {
  const [hover, setHover] = useState<{ date: string; v: number | undefined } | null>(null);
  const { weeks, maxAbs, months } = useMemo(() => {
    const dates = [...daily.keys()].sort();
    if (!dates.length) return { weeks: [] as string[][], maxAbs: 0, months: [] as { idx: number; label: string }[] };
    let start = dates[0];
    while (weekdayOf(start) !== 1) start = addDays(start, -1);
    const end = dates[dates.length - 1];
    const weeks: string[][] = [];
    for (let d = start; d <= end; d = addDays(d, 7)) weeks.push([0, 1, 2, 3, 4].map((i) => addDays(d, i)));
    const months: { idx: number; label: string }[] = [];
    weeks.forEach((w, idx) => {
      const m = w[0].slice(0, 7);
      if (!months.length || months[months.length - 1].label !== m) months.push({ idx, label: m });
    });
    return { weeks, maxAbs: Math.max(1, ...[...daily.values()].map((v) => Math.abs(v))), months };
  }, [daily]);
  if (!weeks.length) return <div className="py-6 text-center text-sm text-muted">Keine Tagesdaten</div>;
  const color = (v: number | undefined) => {
    if (v === undefined) return 'rgb(var(--panel2))';
    if (v === 0) return 'rgb(var(--line))';
    const a = 0.25 + 0.75 * Math.min(1, Math.abs(v) / maxAbs);
    return v > 0 ? `rgb(var(--pos) / ${a})` : `rgb(var(--neg) / ${a})`;
  };
  const sum = [...daily.values()].reduce((a, b) => a + b, 0);
  const green = [...daily.values()].filter((v) => v > 0).length;
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1">
          <div className="relative ml-8 h-4 text-[10px] text-muted">
            {months.map((m) => (
              <span key={m.label} className="absolute" style={{ left: m.idx * 18 }}>
                {m.label.slice(5)}/{m.label.slice(2, 4)}
              </span>
            ))}
          </div>
          {['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((wd, r) => (
            <div key={wd} className="flex items-center gap-[4px]">
              <span className="w-7 text-[10px] text-muted">{wd}</span>
              {weeks.map((w) => {
                const date = w[r];
                const v = daily.get(date);
                return (
                  <div
                    key={date}
                    className="h-[14px] w-[14px] rounded-[3px] ring-accent hover:ring-2"
                    style={{ background: color(v) }}
                    onMouseEnter={() => setHover({ date, v })}
                    onMouseLeave={() => setHover(null)}
                    title={`${formatDateDe(date)}: ${v === undefined ? 'kein Trade' : money(v, ccy)}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted">
        <span>{hover ? `${formatDateDe(hover.date)}: ${hover.v === undefined ? 'kein Trade' : money(hover.v, ccy)}` : 'Feld überfahren für Details'}</span>
        <span className="ml-auto">
          {daily.size} Tage · {green} grün · Summe <span className="text-fg">{money(sum, ccy)}</span>
        </span>
      </div>
    </div>
  );
}
