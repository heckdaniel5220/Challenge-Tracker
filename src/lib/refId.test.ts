import { describe, expect, it } from 'vitest';
import { assignMissingRefIds, nextRefId } from './refId';

describe('personal challenge id', () => {
  it('continues after the highest number', () => {
    expect(nextRefId([])).toBe('C-0001');
    expect(nextRefId([{ refId: 'C-0003' }, { refId: 'MAX-12' }, { refId: undefined }])).toBe('C-0013');
  });
  it('assigns missing ids by purchase date', () => {
    const accs = [
      { id: 'b', label: 'B', purchaseDate: '2026-02-01', refId: undefined as string | undefined },
      { id: 'a', label: 'A', purchaseDate: '2026-01-01', refId: undefined as string | undefined },
      { id: 'c', label: 'C', purchaseDate: '2026-03-01', refId: 'C-0005' }
    ];
    const ch = assignMissingRefIds(accs);
    expect(ch.map((x) => [x.id, x.refId])).toEqual([['a', 'C-0006'], ['b', 'C-0007']]);
  });
});
