// Domain types for Prop Ledger. All money values in USD unless noted.
// All timestamps are stored as UTC ISO strings, session dates as YYYY-MM-DD (CME trading day, ET based).

export type InstrumentCategory = 'Index' | 'Energie' | 'Metall' | 'Zinsen' | 'Währung' | 'Agrar';

export interface Instrument {
  root: string; // primary key, e.g. NQ
  name: string;
  exchange: string;
  tickSize: number;
  tickValue: number;
  pointValue: number;
  category: InstrumentCategory;
  /** Mini/Micro family key, e.g. NQ for both NQ and MNQ. */
  family: string;
}

export type DataFeed = 'Rithmic' | 'Tradovate' | 'CQG' | 'ProjectX';
export const DATA_FEEDS: DataFeed[] = ['Rithmic', 'Tradovate', 'CQG', 'ProjectX'];

export const PLATFORMS = [
  'Tradovate',
  'Rithmic R|Trader',
  'NinjaTrader',
  'ProjectX/TopstepX',
  'Quantower',
  'TradingView',
  'Volumetrica',
  'sonstige'
] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface PayoutSplit {
  /** Trader share in % until `fullUntil` cumulative gross payouts, e.g. 100 */
  firstPct: number;
  /** Cumulative gross payout amount up to which firstPct applies */
  firstUntil: number;
  /** Trader share in % afterwards, e.g. 90 */
  afterPct: number;
}

export interface Firm {
  id: string;
  name: string;
  website?: string;
  platforms: string[];
  dataFeeds: DataFeed[];
  payoutSplit: PayoutSplit;
  payoutRules?: string;
  /** Commission per contract per side, keyed by instrument root */
  commissions: Record<string, number>;
  notes?: string;
}

export type AccountType = 'Eval' | 'PA' | 'Live' | 'Own';
export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'Eval', label: 'Eval' },
  { value: 'PA', label: 'PA/Funded' },
  { value: 'Live', label: 'Live-Funded' },
  { value: 'Own', label: 'Eigenkonto' }
];

export type AccountStatus = 'active' | 'passed' | 'failed' | 'funded' | 'paidout' | 'closed' | 'violation';
export const ACCOUNT_STATUSES: { value: AccountStatus; label: string }[] = [
  { value: 'active', label: 'aktiv' },
  { value: 'passed', label: 'bestanden' },
  { value: 'failed', label: 'nicht bestanden' },
  { value: 'funded', label: 'funded' },
  { value: 'paidout', label: 'ausgezahlt' },
  { value: 'closed', label: 'geschlossen' },
  { value: 'violation', label: 'Regelverstoß' }
];

export const ACCOUNT_SIZES = [25000, 50000, 100000, 150000, 250000, 300000];

export type DrawdownType = 'intraday' | 'eod' | 'static';
export const DRAWDOWN_TYPES: { value: DrawdownType; label: string }[] = [
  { value: 'intraday', label: 'Intraday-Trailing' },
  { value: 'eod', label: 'EOD-Trailing' },
  { value: 'static', label: 'Static' }
];

export interface AccountCost {
  price: number;
  discountCode?: string;
  subscription: boolean;
  subscriptionAmount?: number | null;
  billingDay?: number | null; // 1..31
  activationFee?: number | null;
}

export interface PayoutRules {
  minDays?: number | null; // qualifying days since last payout
  minDailyProfit?: number | null; // a day qualifies if net >= this
  buffer?: number | null; // amount above start balance that must remain
  cap?: number | null; // max gross payout per request
  minPayout?: number | null;
  payoutsToLive?: number | null;
}

export interface AccountRules {
  profitTarget?: number | null;
  drawdownType: DrawdownType;
  maxDrawdown: number;
  /** Trailing stops once liquidation level reaches startBalance + trailingLock */
  trailingLock?: number | null;
  dailyLossLimit?: number | null;
  maxContractsMini?: number | null;
  maxContractsMicro?: number | null;
  scalingPlan?: string;
  minTradingDays?: number | null;
  consistencyPct?: number | null;
  payout: PayoutRules;
}

/** Reusable template: a firm's challenge/plan, e.g. "Apex 50k Eval". Accounts pick one instead of entering rules. */
export interface ChallengeType {
  id: string;
  firmId: string;
  name: string;
  type: AccountType;
  accountSize: number;
  /** List price per purchase */
  price: number;
  subscription: boolean;
  activationFee?: number | null;
  rules: AccountRules;
  /** Type used for the follow-up account after passing (e.g. Eval → PA) */
  nextTypeId?: string | null;
  notes?: string;
  archived?: boolean;
}

export type ClientStatus = 'lead' | 'active' | 'paused' | 'ended';
export const CLIENT_STATUSES: { value: ClientStatus; label: string }[] = [
  { value: 'lead', label: 'Interessent' },
  { value: 'active', label: 'aktiv' },
  { value: 'paused', label: 'pausiert' },
  { value: 'ended', label: 'beendet' }
];

/** Profit split agreed with a client. */
export interface ClientDeal {
  /** My share in % (0–100) */
  myPct: number;
  /** payouts: split on gross payouts, costs stay with whoever paid them. profit: split on payouts − costs (costs shared). */
  base: 'payouts' | 'profit';
  /** Who receives the payouts from the firm */
  payoutsTo: 'client' | 'me';
  /** Who pays evals, resets, activation etc. */
  costsPaidBy: 'client' | 'me';
}

export interface ClientLogEntry {
  id: string;
  at: string; // ISO
  text: string;
}

/** A person = client in the CRM. Accounts (challenges) are registered to a person. */
export interface Person {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Telegram / Discord / WhatsApp handle */
  messenger?: string;
  notes?: string;
  /** UI color for badges */
  color?: string;
  status?: ClientStatus;
  deal?: ClientDeal | null;
  log?: ClientLogEntry[];
  archived?: boolean;
  since?: string; // YYYY-MM-DD
}

/** Money moved between me and a client to settle the split. */
export interface Settlement {
  id: string;
  personId: string;
  date: string; // YYYY-MM-DD
  /** Always positive, USD */
  amount: number;
  direction: 'fromClient' | 'toClient';
  notes?: string;
}

export interface Account {
  id: string;
  firmId: string;
  /** Template the rules come from; rules stay a copy so calculations never depend on the template */
  challengeTypeId?: string | null;
  /** Person the challenge is registered to */
  personId?: string | null;
  label: string;
  accountId: string; // external id, e.g. APEX-12345-07
  /** Personal id, e.g. C-0007 (auto-numbered, editable, unique) */
  refId?: string;
  platform: string;
  accountSize: number;
  type: AccountType;
  status: AccountStatus;
  purchaseDate: string; // YYYY-MM-DD
  cost: AccountCost;
  rules: AccountRules;
  startBalance: number;
  /** Manual balance, used when no trades exist for the account */
  currentBalance?: number | null;
  /** Manual high water mark (used when no trades exist) */
  highWaterMark?: number | null;
  parentAccountId?: string | null;
  copierGroupId?: string | null;
  tags: string[];
  notes?: string;
  /** Hidden from lists, risk and dropdowns; cashflows/trades stay in all totals */
  archived?: boolean;
  /** Account where the opposite (hedge) positions for this challenge are traded */
  hedgeAccountId?: string | null;
}

/** Manual hedge result for a challenge (e.g. hedge on a broker that isn't imported). Signed USD. */
export interface HedgeEntry {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  notes?: string;
}

export interface CredentialFields {
  platformLogin?: string;
  platformPassword?: string;
  rithmicUser?: string;
  rithmicPassword?: string;
  tradovateLogin?: string;
  dashboardUrl?: string;
  dashboardEmail?: string;
  dashboardPassword?: string;
  twoFactorNote?: string;
}

export interface EncryptedBlob {
  iv: string; // base64
  ct: string; // base64
}

export interface Credential {
  id: string;
  accountId: string;
  data: EncryptedBlob; // encrypted CredentialFields JSON
  updatedAt: string;
}

export type CashFlowType =
  | 'Eval-Kauf'
  | 'Reset'
  | 'Monatsabo'
  | 'Aktivierungsgebühr'
  | 'Datenfeed-Gebühr'
  | 'Plattform-Lizenz'
  | 'Refund'
  | 'Payout'
  | 'Sonstiges';
export const CASHFLOW_TYPES: CashFlowType[] = [
  'Eval-Kauf',
  'Reset',
  'Monatsabo',
  'Aktivierungsgebühr',
  'Datenfeed-Gebühr',
  'Plattform-Lizenz',
  'Refund',
  'Payout',
  'Sonstiges'
];
export const INCOME_TYPES: CashFlowType[] = ['Payout', 'Refund'];

export interface CashFlow {
  id: string;
  date: string; // YYYY-MM-DD
  firmId: string;
  accountId?: string | null;
  type: CashFlowType;
  /** Always positive. Direction follows from type (Payout/Refund = income). */
  amount: number;
  currency: string; // default USD
  /** Optional explicit EUR amount. If empty, the monthly FX rate is used. */
  eurAmount?: number | null;
  notes?: string;
  /** Costs only: paid from fresh money (start investment, default) or reinvested from a payout */
  fundedFrom?: 'capital' | 'payout';
  /** Costs paid from a payout: the challenge whose payout was used (optional) */
  fundedFromAccountId?: string | null;
}

export type Direction = 'Long' | 'Short';

export interface Trade {
  id: string;
  accountId: string;
  externalId?: string | null;
  contract: string; // e.g. MNQZ26
  rootSymbol: string; // e.g. MNQ
  direction: Direction;
  contracts: number;
  entryTime: string; // UTC ISO
  exitTime: string; // UTC ISO
  entryPrice: number;
  exitPrice: number;
  points: number; // per contract, signed by result
  ticks: number;
  grossPnl: number;
  commission: number;
  fees: number;
  netPnl: number;
  mae?: number | null; // $ adverse excursion (positive number)
  mfe?: number | null; // $ favourable excursion (positive number)
  strategyTag?: string;
  sessionDate: string; // YYYY-MM-DD
  notes?: string;
  hedgeGroupId?: string | null;
  /** Challenge this trade hedges. null/undefined = automatic matching, '-' = explicitly no hedge */
  hedgeForAccountId?: string | null;
  copierGroupId?: string | null;
  /** Links trades that are copies of each other across accounts */
  copierClusterId?: string | null;
  /** True if an imported grossPnl differed > $1 from the calculated value */
  flagged?: boolean;
  calcGrossPnl?: number;
  source?: string;
}

export type HedgeOutcome = 'open' | 'passed' | 'failed';

export interface HedgeGroup {
  id: string;
  name: string;
  goal?: string;
  notes?: string;
  /** Outcome per account id */
  outcomes: Record<string, HedgeOutcome>;
  closed: boolean;
  createdAt: string;
}

export interface CopierGroup {
  id: string;
  name: string;
  leaderAccountId?: string | null;
  notes?: string;
}

export interface FxRate {
  month: string; // YYYY-MM
  /** EUR per 1 USD */
  usdEur: number;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}
