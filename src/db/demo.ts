import { db, uid } from './db';
import type { Person, Account, ChallengeType, Settlement, HedgeEntry, AccountRules, CashFlow, CopierGroup, Direction, Firm, FxRate, Instrument, Trade } from './types';
import { assignMissingRefIds } from '../lib/refId';
import { buildTrade, clearAllData, type TradeInput } from './repo';
import { addDays, todayBerlin, weekdayOf, zonedToUtc } from '../lib/calc/time';

/** Small deterministic PRNG (mulberry32) so demo data is reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tradingDaysBack(today: string, n: number): string[] {
  const out: string[] = [];
  let d = addDays(today, -1);
  while (out.length < n) {
    const wd = weekdayOf(d);
    if (wd !== 0 && wd !== 6) out.unshift(d);
    d = addDays(d, -1);
  }
  return out;
}

const firmBase = (name: string, website: string, platforms: string[], feeds: Firm['dataFeeds'], split: Firm['payoutSplit'], rules: string, comm: number): Firm => ({
  id: uid(),
  name,
  website,
  platforms,
  dataFeeds: feeds,
  payoutSplit: split,
  payoutRules: rules,
  commissions: { NQ: comm, ES: comm, MNQ: +(comm / 3).toFixed(2), MES: +(comm / 3).toFixed(2), YM: comm, MYM: +(comm / 3).toFixed(2), RTY: comm, M2K: +(comm / 3).toFixed(2), CL: comm + 0.3, MCL: 0.5, GC: comm + 0.3, MGC: 0.5 },
  notes: 'Demo-Firma'
});

export async function loadDemoData(): Promise<void> {
  await clearAllData();
  const R = rng(42);
  const instruments: Instrument[] = await db.instruments.toArray();
  const today = todayBerlin();
  const days = tradingDaysBack(today, 70);

  const apex = firmBase('Apex Trader Funding', 'https://apextraderfunding.com', ['Tradovate', 'Rithmic R|Trader', 'NinjaTrader'], ['Rithmic', 'Tradovate'], { firstPct: 100, firstUntil: 25000, afterPct: 90 }, '8 Trading-Tage, 5 davon ≥ $50; Safety Net = DD + $100; Consistency 30 %.', 1.55);
  const topstep = firmBase('Topstep', 'https://topstep.com', ['ProjectX/TopstepX', 'NinjaTrader', 'Quantower'], ['ProjectX'], { firstPct: 100, firstUntil: 10000, afterPct: 90 }, '5 Gewinntage ≥ $200; max. 50 % der Balance pro Payout.', 1.4);
  const tradeify = firmBase('Tradeify', 'https://tradeify.co', ['Tradovate', 'NinjaTrader', 'TradingView'], ['Tradovate'], { firstPct: 100, firstUntil: 15000, afterPct: 90 }, 'Consistency 40 %, min. 7 Tage.', 1.29);
  const lucid = firmBase('Lucid Trading', 'https://lucidtrading.com', ['Tradovate', 'Rithmic R|Trader', 'Quantower'], ['Rithmic'], { firstPct: 90, firstUntil: 0, afterPct: 90 }, 'Consistency 50 %; Payout nach 5 Tagen.', 1.5);
  const firms = [apex, topstep, tradeify, lucid];

  const apexRules = (pa: boolean): AccountRules => ({
    profitTarget: pa ? null : 3000,
    drawdownType: 'intraday',
    maxDrawdown: 2500,
    trailingLock: 100,
    dailyLossLimit: null,
    maxContractsMini: 10,
    maxContractsMicro: 100,
    scalingPlan: pa ? 'Halbe Kontrakte bis Safety Net erreicht' : '',
    minTradingDays: pa ? null : 7,
    consistencyPct: pa ? 30 : null,
    payout: pa ? { minDays: 8, minDailyProfit: 50, buffer: 2600, cap: 2000, minPayout: 500, payoutsToLive: 6 } : {}
  });
  const topRules = (pa: boolean): AccountRules => ({
    profitTarget: pa ? null : 3000,
    drawdownType: 'eod',
    maxDrawdown: 2000,
    trailingLock: 0,
    dailyLossLimit: 1000,
    maxContractsMini: 5,
    maxContractsMicro: 50,
    scalingPlan: pa ? 'Scaling: 2 → 3 → 5 Minis ab $1.500 / $2.000 Profit' : '',
    minTradingDays: pa ? null : 2,
    consistencyPct: pa ? null : 50,
    payout: pa ? { minDays: 5, minDailyProfit: 200, buffer: 0, cap: 5000, minPayout: 125, payoutsToLive: 5 } : {}
  });
  const tradeifyRules: AccountRules = { profitTarget: 3000, drawdownType: 'eod', maxDrawdown: 2000, trailingLock: 100, dailyLossLimit: 1250, maxContractsMini: 4, maxContractsMicro: 40, minTradingDays: 3, consistencyPct: 40, payout: {} };
  const lucidRules: AccountRules = { profitTarget: 3000, drawdownType: 'eod', maxDrawdown: 2000, trailingLock: 100, dailyLossLimit: null, maxContractsMini: 4, maxContractsMicro: 40, minTradingDays: 1, consistencyPct: 50, payout: {} };
  const ownRules: AccountRules = { drawdownType: 'static', maxDrawdown: 5000, payout: {} };

  const mk = (p: Partial<Account> & Pick<Account, 'firmId' | 'label' | 'type' | 'status' | 'rules'>): Account => ({
    id: uid(),
    accountId: '',
    platform: 'Tradovate',
    accountSize: 50000,
    purchaseDate: days[0],
    cost: { price: 0, subscription: false },
    startBalance: 50000,
    tags: [],
    parentAccountId: null,
    copierGroupId: null,
    notes: '',
    ...p
  });

  const copier: CopierGroup = { id: uid(), name: 'Copier MNQ/MES Trio', notes: 'Replikanto/Tradovate Group Trading', leaderAccountId: null };

  const E1 = mk({ firmId: apex.id, label: 'Apex 50k #1', accountId: 'APEX-41872-01', type: 'Eval', status: 'passed', rules: apexRules(false), purchaseDate: days[0], cost: { price: 35, discountCode: 'SAVE90', subscription: false }, tags: ['nq'] });
  const P1 = mk({ firmId: apex.id, label: 'Apex PA 50k #1', accountId: 'PA-APEX-41872-01', type: 'PA', status: 'active', rules: apexRules(true), purchaseDate: days[12], parentAccountId: E1.id, cost: { price: 0, subscription: false, activationFee: 130 }, tags: ['nq', 'payout'] });
  const E2 = mk({ firmId: apex.id, label: 'Apex 50k #2', accountId: 'APEX-41872-02', type: 'Eval', status: 'failed', rules: apexRules(false), purchaseDate: days[20], cost: { price: 167, subscription: true, subscriptionAmount: 167, billingDay: 3 }, tags: ['hedge'] });
  const E3 = mk({ firmId: apex.id, label: 'Apex 100k Copier', accountId: 'APEX-41872-03', type: 'Eval', status: 'active', accountSize: 100000, startBalance: 100000, rules: { ...apexRules(false), maxDrawdown: 3000, profitTarget: 6000 }, purchaseDate: days[30], cost: { price: 46, subscription: true, subscriptionAmount: 46, billingDay: 18 }, copierGroupId: copier.id, tags: ['copier'] });
  const E4 = mk({ firmId: topstep.id, label: 'Topstep 50k Combine', accountId: 'S1NOV1234567', platform: 'ProjectX/TopstepX', type: 'Eval', status: 'active', rules: topRules(false), purchaseDate: days[30], cost: { price: 49, subscription: true, subscriptionAmount: 49, billingDay: 21 }, copierGroupId: copier.id, tags: ['copier'] });
  const E5 = mk({ firmId: tradeify.id, label: 'Tradeify 50k Growth', accountId: 'TDFY-50-8812', type: 'Eval', status: 'active', rules: tradeifyRules, purchaseDate: days[30], cost: { price: 97, subscription: true, subscriptionAmount: 97, billingDay: 25 }, copierGroupId: copier.id, tags: ['copier'] });
  const E6 = mk({ firmId: topstep.id, label: 'Topstep 50k Combine #2', accountId: 'S1SEP7654321', platform: 'ProjectX/TopstepX', type: 'Eval', status: 'passed', rules: topRules(false), purchaseDate: days[2], cost: { price: 49, subscription: false }, tags: [] });
  const P2 = mk({ firmId: topstep.id, label: 'Topstep XFA 50k', accountId: 'EXPRESS-50K-9931', platform: 'ProjectX/TopstepX', type: 'PA', status: 'funded', rules: topRules(true), purchaseDate: days[16], parentAccountId: E6.id, cost: { price: 0, subscription: false, activationFee: 149 }, tags: ['payout'] });
  const E7 = mk({ firmId: lucid.id, label: 'Lucid 50k Flex', accountId: 'LT-50F-22019', platform: 'Rithmic R|Trader', type: 'Eval', status: 'violation', rules: lucidRules, purchaseDate: days[40], cost: { price: 80, subscription: false }, tags: ['hedge'] });
  const OWN = mk({ firmId: '', label: 'Eigenkonto AMP', accountId: 'AMP-100233', platform: 'NinjaTrader', type: 'Own', status: 'active', accountSize: 25000, startBalance: 25000, rules: ownRules, purchaseDate: days[0], tags: ['hedge'] });
  const accounts = [E1, P1, E2, E3, E4, E5, E6, P2, E7, OWN];
  const ctype = (firm: Firm, name: string, type: ChallengeType['type'], size: number, price: number, subscription: boolean, rules: AccountRules, activationFee = 0): ChallengeType => ({ id: uid(), firmId: firm.id, name, type, accountSize: size, price, subscription, activationFee, rules, nextTypeId: null, notes: '' });
  const ctApexPa = ctype(apex, 'Apex 50k PA', 'PA', 50000, 0, false, apexRules(true), 130);
  const ctApex50 = { ...ctype(apex, 'Apex 50k Eval', 'Eval', 50000, 167, true, apexRules(false)), nextTypeId: ctApexPa.id };
  const ctApex100 = ctype(apex, 'Apex 100k Eval', 'Eval', 100000, 207, true, { ...apexRules(false), maxDrawdown: 3000, profitTarget: 6000 });
  const ctTopXfa = ctype(topstep, 'Topstep 50k XFA', 'PA', 50000, 0, false, topRules(true), 149);
  const ctTop50 = { ...ctype(topstep, 'Topstep 50k Combine', 'Eval', 50000, 49, true, topRules(false)), nextTypeId: ctTopXfa.id };
  const ctTradeify = ctype(tradeify, 'Tradeify 50k Growth', 'Eval', 50000, 97, true, tradeifyRules);
  const ctLucid = ctype(lucid, 'Lucid 50k Flex', 'Eval', 50000, 80, false, lucidRules);
  const challengeTypes = [ctApex50, ctApexPa, ctApex100, ctTop50, ctTopXfa, ctTradeify, ctLucid];
  const link: [ChallengeType, Account[]][] = [[ctApex50, [E1, E2]], [ctApexPa, [P1]], [ctApex100, [E3]], [ctTop50, [E4, E6]], [ctTopXfa, [P2]], [ctTradeify, [E5]], [ctLucid, [E7]]];
  for (const [ct, accs] of link) for (const a of accs) a.challengeTypeId = ct.id;
  const persons: Person[] = [
    { id: uid(), name: 'Ich', notes: 'eigene Accounts', color: '#338ced', status: 'active', deal: null, log: [], since: days[0] },
    {
      id: uid(), name: 'Max M.', email: 'max@example.com', messenger: '@max_trades', phone: '+49 151 0000000', notes: 'Apex + Lucid. Zahlt Evals selbst, Payouts gehen an ihn.', color: '#e76624', status: 'active', since: days[0],
      deal: { myPct: 30, base: 'payouts', payoutsTo: 'client', costsPaidBy: 'client' },
      log: [
        { id: uid(), at: `${days[60]}T17:30:00.000Z`, text: 'Call: will 2 weitere Apex-Evals, Budget 400 $' },
        { id: uid(), at: `${days[38]}T09:10:00.000Z`, text: 'Erster Payout durch – Anteil per PayPal angefragt' }
      ]
    },
    {
      id: uid(), name: 'Lisa K.', email: 'lisa@example.com', messenger: 'Discord lisa.k', notes: 'Topstep. Ich zahle die Kosten, Split auf Gewinn.', color: '#00a888', status: 'active', since: days[2],
      deal: { myPct: 50, base: 'profit', payoutsTo: 'client', costsPaidBy: 'me' },
      log: [{ id: uid(), at: `${days[50]}T12:00:00.000Z`, text: 'XFA-Payout 900 $ bestätigt' }]
    },
    { id: uid(), name: 'Tom R.', messenger: '@tomr', notes: 'Interessiert an 3× 50k, meldet sich nach Gehalt.', color: '#9887ef', status: 'lead', deal: { myPct: 40, base: 'payouts', payoutsTo: 'client', costsPaidBy: 'client' }, log: [{ id: uid(), at: `${days[66]}T19:00:00.000Z`, text: 'Erstgespräch, Konditionen 40/60 geschickt' }], since: days[66] }
  ];
  const [ich, max, lisa] = persons;
  for (const a of [E3, E4, E5, OWN]) a.personId = ich.id;
  for (const a of [E1, P1, E2, E7]) a.personId = max.id;
  for (const a of [E6, P2]) a.personId = lisa.id;
  copier.leaderAccountId = E3.id;
  E2.archived = true; // failed eval – archived, history stays
  // every challenge is hedged: Lucid on the own AMP account, Apex PA against Apex Eval #2 (both matched by time), the rest booked manually
  E7.hedgeAccountId = OWN.id;
  P1.hedgeAccountId = E2.id;
  const he = (acc: Account, date: string, amount: number, notes: string): HedgeEntry => ({ id: uid(), accountId: acc.id, date, amount, notes });
  const hedgeEntries: HedgeEntry[] = [
    he(E1, days[10], -180, 'MNQ-Hedge auf IBKR, Eval bestanden'),
    he(E2, days[26], 140, 'ES-Hedge auf IBKR vor Reset'),
    he(E3, days[50], -95, 'Copier-Gegenseite auf IBKR'),
    he(E4, days[52], -60, 'Copier-Gegenseite auf IBKR'),
    he(E5, days[52], -55, 'Copier-Gegenseite auf IBKR'),
    he(E6, days[14], -210, 'Combine bestanden, Hedge-Verlust'),
    he(P2, days[48], -120, 'XFA vor Payout abgesichert')
  ];
  const settlements: Settlement[] = [{ id: uid(), personId: max.id, date: days[40], amount: 300, direction: 'fromClient', notes: 'PayPal – Anteil 1. Payout' }];

  const firmOf = (a: Account) => firms.find((f) => f.id === a.firmId) ?? null;
  const base: Record<string, number> = { NQ: 21000, MNQ: 21000, ES: 6000, MES: 6000 };
  const tick: Record<string, number> = { NQ: 0.25, MNQ: 0.25, ES: 0.25, MES: 0.25 };
  const rt = (x: number, root: string) => Math.round(x / tick[root]) * tick[root];
  const contractCode = (root: string) => `${root}Z26`;
  const timeOn = (day: string, minuteOffset: number): string => {
    // US cash session 09:35 ET + offset minutes
    const [y, m, d] = day.split('-').map(Number);
    return zonedToUtc(y, m, d, 9, 35, 0, 'America/New_York').getTime() + minuteOffset * 60000 + Math.floor(R() * 50) * 1000 + '';
  };
  const iso = (ms: string) => new Date(Number(ms)).toISOString();

  const trades: Trade[] = [];
  const add = (input: TradeInput, acc: Account) => trades.push(buildTrade({ ...input, source: 'demo' }, instruments, firmOf(acc)));

  const randomTrade = (acc: Account, day: string, root: string, drift: number, contracts: number, slot: number) => {
    const dir: Direction = R() > 0.5 ? 'Long' : 'Short';
    const entry = rt(base[root] + (R() - 0.5) * 200 * (root.endsWith('Q') ? 1 : 0.3), root);
    const scale = root.includes('NQ') ? 1 : 0.25;
    const move = ((R() - 0.5) * 40 + drift) * scale;
    const exit = rt(entry + move * (dir === 'Long' ? 1 : -1), root);
    const t0 = timeOn(day, slot * 35 + Math.floor(R() * 20));
    const t1 = String(Number(t0) + (2 + Math.floor(R() * 25)) * 60000);
    const mfe = Math.abs(move) * (root === 'NQ' ? 20 : root === 'MNQ' ? 2 : root === 'ES' ? 50 : 5) * contracts * (1 + R() * 0.4);
    add({ accountId: acc.id, contract: contractCode(root), direction: dir, contracts, entryTime: iso(t0), exitTime: iso(t1), entryPrice: entry, exitPrice: exit, strategyTag: ['ORB', 'VWAP-Reclaim', 'Trend-Pullback', 'Reversal'][Math.floor(R() * 4)], mfe: move > 0 ? Math.round(mfe) : null }, acc);
  };

  // --- copier cluster trades: 15 clusters × 3 accounts, one fill missing → 44 trades
  const copierAccs = [E3, E4, E5];
  const copierDays = days.slice(-30).filter((_, i) => i % 2 === 0).slice(0, 15);
  copierDays.forEach((day, ci) => {
    const root = ci % 3 === 0 ? 'MES' : 'MNQ';
    const dir: Direction = R() > 0.45 ? 'Long' : 'Short';
    const entry = rt(base[root] + (R() - 0.5) * 100, root);
    const move = (R() - 0.35) * (root === 'MNQ' ? 40 : 10);
    const t0 = Number(timeOn(day, 20));
    const holdMs = (5 + Math.floor(R() * 30)) * 60000;
    const clusterId = uid();
    copierAccs.forEach((acc, ai) => {
      if (ci === 7 && ai === 2) return; // missing fill on Tradeify
      const slip = ai === 0 ? 0 : tick[root] * Math.floor(R() * 3);
      const e = rt(entry + (dir === 'Long' ? slip : -slip), root);
      const x = rt(entry + move * (dir === 'Long' ? 1 : -1) - (dir === 'Long' ? slip : -slip) * 0.5, root);
      add({ accountId: acc.id, contract: contractCode(root), direction: dir, contracts: 3, entryTime: iso(String(t0 + ai * 900)), exitTime: iso(String(t0 + holdMs + ai * 700)), entryPrice: e, exitPrice: x, strategyTag: 'Copier', copierGroupId: copier.id, copierClusterId: clusterId }, acc);
    });
  });

  // --- hedge groups (4 trades)
  {
    const day = days[45];
    const t0 = Number(timeOn(day, 5));
    add({ accountId: E7.id, contract: 'NQZ26', direction: 'Long', contracts: 1, entryTime: iso(String(t0)), exitTime: iso(String(t0 + 18 * 60000)), entryPrice: 21050, exitPrice: 20950, strategyTag: 'Hedge' }, E7);
    add({ accountId: OWN.id, contract: 'MNQZ26', direction: 'Short', contracts: 10, entryTime: iso(String(t0 + 40000)), exitTime: iso(String(t0 + 18 * 60000 + 5000)), entryPrice: 21049.5, exitPrice: 20950.75, hedgeForAccountId: E7.id, strategyTag: 'Hedge' }, OWN);
    const day2 = days[28];
    const t1 = Number(timeOn(day2, 60));
    add({ accountId: P1.id, contract: 'ESZ26', direction: 'Long', contracts: 1, entryTime: iso(String(t1)), exitTime: iso(String(t1 + 25 * 60000)), entryPrice: 6010, exitPrice: 6034.5, strategyTag: 'Hedge' }, P1);
    add({ accountId: E2.id, contract: 'MESZ26', direction: 'Short', contracts: 10, entryTime: iso(String(t1 + 30000)), exitTime: iso(String(t1 + 25 * 60000 + 2000)), entryPrice: 6010.25, exitPrice: 6034.75, strategyTag: 'Hedge' }, E2);
  }

  // --- regular trades: 72
  const plan: { acc: Account; n: number; roots: string[]; drift: number; contracts: number; from: number; to: number }[] = [
    { acc: E1, n: 10, roots: ['NQ', 'MNQ'], drift: 9, contracts: 1, from: 1, to: 11 },
    { acc: P1, n: 25, roots: ['NQ', 'MNQ'], drift: 11, contracts: 1, from: 13, to: 69 },
    { acc: E6, n: 10, roots: ['ES', 'MES'], drift: 10, contracts: 2, from: 3, to: 15 },
    { acc: P2, n: 20, roots: ['ES', 'MES', 'MNQ'], drift: 9, contracts: 2, from: 17, to: 69 },
    { acc: OWN, n: 7, roots: ['MES', 'MNQ'], drift: 2, contracts: 2, from: 5, to: 69 }
  ];
  for (const p of plan) {
    for (let i = 0; i < p.n; i++) {
      const di = p.from + Math.floor(((p.to - p.from) * i) / p.n);
      const root = p.roots[i % p.roots.length];
      const c = root.startsWith('M') ? p.contracts * 5 : p.contracts;
      randomTrade(p.acc, days[di], root, p.drift, c, i % 3);
    }
  }

  // --- cashflows
  const cf = (date: string, firm: Firm, type: CashFlow['type'], amount: number, acc?: Account, notes = ''): CashFlow => ({ id: uid(), date, firmId: firm.id, accountId: acc?.id ?? null, type, amount, currency: 'USD', eurAmount: null, notes });
  const cashflows: CashFlow[] = [
    cf(days[0], apex, 'Eval-Kauf', 35, E1, 'Code SAVE90'),
    cf(days[12], apex, 'Aktivierungsgebühr', 130, P1),
    cf(days[20], apex, 'Eval-Kauf', 167, E2),
    { ...cf(days[41], apex, 'Monatsabo', 167, E2), fundedFrom: 'payout', fundedFromAccountId: P1.id },
    cf(days[25], apex, 'Reset', 80, E2),
    cf(days[30], apex, 'Eval-Kauf', 46, E3),
    cf(days[30], topstep, 'Eval-Kauf', 49, E4),
    cf(days[30], tradeify, 'Eval-Kauf', 97, E5),
    cf(days[2], topstep, 'Eval-Kauf', 49, E6),
    cf(days[16], topstep, 'Aktivierungsgebühr', 149, P2),
    cf(days[40], lucid, 'Eval-Kauf', 80, E7),
    { ...cf(days[40], lucid, 'Datenfeed-Gebühr', 7, E7, 'CME Non-Pro'), fundedFrom: 'payout', fundedFromAccountId: P1.id },
    cf(days[45], lucid, 'Refund', 20, E7, 'Kulanz'),
    cf(days[38], apex, 'Payout', 1000, P1, '1. Payout'),
    cf(days[60], apex, 'Payout', 800, P1, '2. Payout'),
    cf(days[50], topstep, 'Payout', 900, P2, '1. Payout')
  ];

  // FX rates for the last 8 months
  const fx: FxRate[] = [];
  const [ty, tm] = today.split('-').map(Number);
  for (let k = 7; k >= 0; k--) {
    const d = new Date(Date.UTC(ty, tm - 1 - k, 1));
    fx.push({ month: d.toISOString().slice(0, 7), usdEur: +(0.86 + R() * 0.06).toFixed(4) });
  }

  await db.transaction('rw', [db.persons, db.settlements, db.challengeTypes, db.firms, db.accounts, db.trades, db.cashflows, db.hedgeEntries, db.copierGroups, db.fxRates], async () => {
    await db.persons.bulkPut(persons);
    await db.settlements.bulkPut(settlements);
    await db.challengeTypes.bulkPut(challengeTypes);
    await db.firms.bulkPut(firms);
    assignMissingRefIds(accounts);
    await db.accounts.bulkPut(accounts);
    await db.trades.bulkPut(trades);
    await db.cashflows.bulkPut(cashflows);
    await db.hedgeEntries.bulkPut(hedgeEntries);
    await db.copierGroups.bulkPut([copier]);
    await db.fxRates.bulkPut(fx);
  });
}
