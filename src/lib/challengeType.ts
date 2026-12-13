import type { Account, AccountRules, ChallengeType } from '../db/types';
import { DRAWDOWN_TYPES } from '../db/types';

const cloneRules = (r: AccountRules): AccountRules => ({ ...r, payout: { ...r.payout } });

/** Fill an account from a challenge type (firm, size, type, rules, list price). */
export function applyChallengeType(a: Account, ct: ChallengeType): Account {
  const day = Number(a.purchaseDate.slice(8, 10)) || null;
  return {
    ...a,
    challengeTypeId: ct.id,
    firmId: ct.firmId,
    type: ct.type,
    accountSize: ct.accountSize,
    startBalance: ct.accountSize,
    rules: cloneRules(ct.rules),
    cost: {
      ...a.cost,
      price: ct.price,
      subscription: ct.subscription,
      subscriptionAmount: ct.subscription ? ct.price : null,
      billingDay: ct.subscription ? day : null,
      activationFee: ct.activationFee ?? 0
    }
  };
}

/** Accounts linked to the type get the type's current rules (cost stays historical). */
export function syncRulesFromType(a: Account, ct: ChallengeType): Account {
  return { ...a, rules: cloneRules(ct.rules) };
}

const k = (v: number) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v));

export function rulesSummary(r: AccountRules): string {
  const dd = DRAWDOWN_TYPES.find((x) => x.value === r.drawdownType)?.label.replace('-Trailing', '') ?? r.drawdownType;
  const parts = [
    r.profitTarget ? `Target ${k(r.profitTarget)}` : null,
    `${dd} DD ${k(r.maxDrawdown)}`,
    r.trailingLock !== null && r.trailingLock !== undefined ? `Lock +${r.trailingLock}` : null,
    r.dailyLossLimit ? `DLL ${k(r.dailyLossLimit)}` : null,
    r.maxContractsMini || r.maxContractsMicro ? `${r.maxContractsMini ?? '–'}/${r.maxContractsMicro ?? '–'} Kontr.` : null,
    r.minTradingDays ? `${r.minTradingDays} Tage` : null,
    r.consistencyPct ? `Cons. ${r.consistencyPct} %` : null
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Next free "#n" label for a type, e.g. "Apex 50k #3". */
export function nextLabel(ct: ChallengeType, firmName: string, existing: Account[]): string {
  const base = ct.name.toLowerCase().startsWith(firmName.toLowerCase().split(' ')[0]) ? ct.name : `${firmName.split(' ')[0]} ${ct.name}`;
  const n = existing.filter((a) => a.challengeTypeId === ct.id).length + 1;
  let i = n;
  while (existing.some((a) => a.label === `${base} #${i}`)) i++;
  return `${base} #${i}`;
}
