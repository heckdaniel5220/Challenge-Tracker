export type WidgetSize = 'full' | 'half' | 'third';

export interface LayoutItem {
  id: string;
  visible: boolean;
  size?: WidgetSize;
}

export interface DashboardLayout {
  kpis: LayoutItem[];
  widgets: LayoutItem[];
}

export const KPI_DEFS: { id: string; label: string }[] = [
  { id: 'invested', label: 'Gesamt investiert' },
  { id: 'paidOut', label: 'Gesamt ausgezahlt' },
  { id: 'net', label: 'Netto' },
  { id: 'subs', label: 'Laufende Abos / Monat' },
  { id: 'funded', label: 'Funded-Kapital aktiv' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'passRate', label: 'Pass-Rate Eval→PA' },
  { id: 'paPayout', label: 'PA→1. Payout' },
  { id: 'capital', label: 'Startinvestment' },
  { id: 'costPerPass', label: 'Ø Kosten / bestandenes Eval' },
  { id: 'tradingPnl', label: 'Trading-PnL' },
  { id: 'hedge', label: 'Hedge-Ergebnis' }
];

export const WIDGET_DEFS: { id: string; label: string; size: WidgetSize }[] = [
  { id: 'persons', label: 'Pro Kunde', size: 'full' },
  { id: 'risk', label: 'Risiko – aktive Accounts', size: 'full' },
  { id: 'cumCashflow', label: 'Kumulierter Cashflow', size: 'half' },
  { id: 'monthly', label: 'Monatliche Kosten & Payouts', size: 'half' },
  { id: 'firmNet', label: 'Netto pro Firma', size: 'half' },
  { id: 'equity', label: 'Equity-Kurve & Liquidation-Level', size: 'half' },
  { id: 'calendar', label: 'Kalender – Tages-PnL', size: 'full' },
  { id: 'pnlInstrument', label: 'PnL nach Instrument', size: 'third' },
  { id: 'pnlWeekday', label: 'PnL nach Wochentag', size: 'third' },
  { id: 'pnlHour', label: 'PnL nach Uhrzeit', size: 'third' }
];

export function defaultLayout(): DashboardLayout {
  return {
    kpis: KPI_DEFS.map((k) => ({ id: k.id, visible: true })),
    widgets: WIDGET_DEFS.map((w) => ({ id: w.id, visible: true, size: w.size }))
  };
}

/** Saved layout merged with the current definitions: unknown ids dropped, new ones inserted at their default position. */
export function normalizeLayout(saved: Partial<DashboardLayout> | null | undefined): DashboardLayout {
  const merge = (items: LayoutItem[] | undefined, defs: { id: string; size?: WidgetSize }[]): LayoutItem[] => {
    const known = new Set(defs.map((x) => x.id));
    const out = (items ?? []).filter((x, i, arr) => known.has(x.id) && arr.findIndex((y) => y.id === x.id) === i).map((x) => ({ ...x }));
    defs.forEach((def, idx) => {
      if (out.some((x) => x.id === def.id)) return;
      const prevId = defs[idx - 1]?.id;
      const at = prevId ? out.findIndex((x) => x.id === prevId) + 1 : 0;
      out.splice(at, 0, { id: def.id, visible: true, ...(def.size ? { size: def.size } : {}) });
    });
    return out.map((x) => {
      const def = defs.find((d) => d.id === x.id);
      return def?.size ? { ...x, size: x.size ?? def.size } : x;
    });
  };
  return { kpis: merge(saved?.kpis, KPI_DEFS), widgets: merge(saved?.widgets, WIDGET_DEFS) };
}

/** Move item `from` to the position of `to` (insert before it; after it when moving down). */
export function moveItem<T extends { id: string }>(items: T[], from: string, to: string): T[] {
  const i = items.findIndex((x) => x.id === from);
  const j = items.findIndex((x) => x.id === to);
  if (i < 0 || j < 0 || i === j) return items;
  const out = [...items];
  const [it] = out.splice(i, 1);
  out.splice(j, 0, it);
  return out;
}

export function stepItem<T extends { id: string }>(items: T[], id: string, delta: -1 | 1): T[] {
  const i = items.findIndex((x) => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= items.length) return items;
  return moveItem(items, id, items[j].id);
}

export const SIZE_CYCLE: WidgetSize[] = ['full', 'half', 'third'];
export const SIZE_CLASS: Record<WidgetSize, string> = { full: 'xl:col-span-6', half: 'xl:col-span-3', third: 'xl:col-span-2' };
