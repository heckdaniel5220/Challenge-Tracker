import { describe, expect, it } from 'vitest';
import { defaultLayout, moveItem, normalizeLayout, stepItem } from './dashboardLayout';

describe('dashboard layout', () => {
  it('default contains all KPIs and widgets', () => {
    const l = defaultLayout();
    expect(l.kpis.length).toBe(12);
    expect(l.widgets[0]).toEqual({ id: 'persons', visible: true, size: 'full' });
  });
  it('normalize keeps saved order/visibility, drops unknown and inserts new items', () => {
    const l = normalizeLayout({ widgets: [{ id: 'calendar', visible: true }, { id: 'risk', visible: false, size: 'half' }, { id: 'gone', visible: true }, { id: 'persons', visible: true }], kpis: [{ id: 'net', visible: false }] });
    const ids = l.widgets.map((w) => w.id);
    expect(ids[0]).toBe('calendar');
    expect(ids.indexOf('risk')).toBeLessThan(ids.indexOf('persons'));
    expect(ids.indexOf('cumCashflow')).toBe(ids.indexOf('risk') + 1);
    expect(ids.indexOf('pnlInstrument')).toBe(ids.indexOf('calendar') + 1);
    expect(l.widgets.find((w) => w.id === 'risk')).toEqual({ id: 'risk', visible: false, size: 'half' });
    expect(l.widgets.find((w) => w.id === 'persons')?.size).toBe('full');
    expect(l.widgets.some((w) => w.id === 'gone')).toBe(false);
    expect(l.widgets.length).toBe(10);
    expect(l.kpis[0]).toEqual({ id: 'invested', visible: true });
    expect(l.kpis.find((k) => k.id === 'net')?.visible).toBe(false);
  });
  it('moves and steps items', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
    expect(moveItem(items, 'a', 'c').map((x) => x.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(items, 'd', 'b').map((x) => x.id)).toEqual(['a', 'd', 'b', 'c']);
    expect(stepItem(items, 'a', -1)).toBe(items);
    expect(stepItem(items, 'b', 1).map((x) => x.id)).toEqual(['a', 'c', 'b', 'd']);
  });
});
