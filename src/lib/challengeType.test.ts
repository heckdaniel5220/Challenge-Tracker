import { describe, expect, it } from 'vitest';
import { applyChallengeType, nextLabel, rulesSummary, syncRulesFromType } from './challengeType';
import type { Account, ChallengeType } from '../db/types';

const ct: ChallengeType = {
  id: 'ct1', firmId: 'f1', name: '50k Eval', type: 'Eval', accountSize: 50000, price: 167, subscription: true, activationFee: 0,
  rules: { profitTarget: 3000, drawdownType: 'eod', maxDrawdown: 2000, trailingLock: 100, dailyLossLimit: 1000, maxContractsMini: 4, maxContractsMicro: 40, payout: { minDays: 8 } }
};
const acc = (p: Partial<Account> = {}): Account => ({
  id: 'a1', firmId: '', label: '', accountId: '', platform: 'Tradovate', accountSize: 25000, type: 'Own', status: 'active', purchaseDate: '2026-11-18',
  cost: { price: 0, subscription: false }, rules: { drawdownType: 'static', maxDrawdown: 1, payout: {} }, startBalance: 25000, tags: [], ...p
});

describe('challenge types', () => {
  it('applies firm, size, rules and cost', () => {
    const a = applyChallengeType(acc(), ct);
    expect(a).toMatchObject({ challengeTypeId: 'ct1', firmId: 'f1', type: 'Eval', accountSize: 50000, startBalance: 50000 });
    expect(a.rules.maxDrawdown).toBe(2000);
    expect(a.cost).toMatchObject({ price: 167, subscription: true, subscriptionAmount: 167, billingDay: 18 });
    a.rules.payout.minDays = 1;
    expect(ct.rules.payout.minDays).toBe(8); // deep copy
  });
  it('syncs only rules', () => {
    const a = syncRulesFromType(acc({ cost: { price: 40, subscription: false } }), { ...ct, rules: { ...ct.rules, maxDrawdown: 2500 } });
    expect(a.rules.maxDrawdown).toBe(2500);
    expect(a.cost.price).toBe(40);
  });
  it('summarizes rules', () => {
    expect(rulesSummary(ct.rules)).toBe('Target 3k · EOD DD 2k · Lock +100 · DLL 1k · 4/40 Kontr.');
  });
  it('numbers labels', () => {
    expect(nextLabel(ct, 'Apex Trader Funding', [acc({ challengeTypeId: 'ct1', label: 'Apex 50k Eval #1' })])).toBe('Apex 50k Eval #2');
  });
});
