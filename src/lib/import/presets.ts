export type ImportMode = 'trades' | 'fills';

export type TradeField =
  | 'account'
  | 'externalId'
  | 'contract'
  | 'direction'
  | 'contracts'
  | 'entryTime'
  | 'exitTime'
  | 'entryPrice'
  | 'exitPrice'
  | 'buyPrice'
  | 'sellPrice'
  | 'buyTime'
  | 'sellTime'
  | 'grossPnl'
  | 'commission'
  | 'fees'
  | 'mae'
  | 'mfe';

export type FillField = 'account' | 'fillId' | 'contract' | 'side' | 'qty' | 'price' | 'time' | 'date' | 'commission' | 'status';

export const TRADE_FIELDS: { key: TradeField; label: string }[] = [
  { key: 'account', label: 'Account (optional)' },
  { key: 'externalId', label: 'Trade-ID' },
  { key: 'contract', label: 'Kontrakt *' },
  { key: 'direction', label: 'Richtung (Long/Short)' },
  { key: 'contracts', label: 'Kontrakte *' },
  { key: 'entryTime', label: 'Entry-Zeit' },
  { key: 'exitTime', label: 'Exit-Zeit' },
  { key: 'entryPrice', label: 'Entry-Preis' },
  { key: 'exitPrice', label: 'Exit-Preis' },
  { key: 'buyPrice', label: 'Buy-Preis (statt Entry/Exit)' },
  { key: 'sellPrice', label: 'Sell-Preis (statt Entry/Exit)' },
  { key: 'buyTime', label: 'Buy-Zeit (statt Entry/Exit)' },
  { key: 'sellTime', label: 'Sell-Zeit (statt Entry/Exit)' },
  { key: 'grossPnl', label: 'PnL (brutto, importiert)' },
  { key: 'commission', label: 'Commission' },
  { key: 'fees', label: 'Fees' },
  { key: 'mae', label: 'MAE $' },
  { key: 'mfe', label: 'MFE $' }
];

export const FILL_FIELDS: { key: FillField; label: string }[] = [
  { key: 'account', label: 'Account (optional)' },
  { key: 'fillId', label: 'Fill-/Order-ID' },
  { key: 'contract', label: 'Kontrakt *' },
  { key: 'side', label: 'Seite (Buy/Sell) *' },
  { key: 'qty', label: 'Menge *' },
  { key: 'price', label: 'Preis *' },
  { key: 'time', label: 'Zeit *' },
  { key: 'date', label: 'Datum (falls Zeit ohne Datum)' },
  { key: 'commission', label: 'Commission' },
  { key: 'status', label: 'Status (nur Filled)' }
];

export interface ImportPreset {
  id: string;
  label: string;
  platform: string;
  mode: ImportMode;
  /** candidate header names per field (case-insensitive) */
  candidates: Partial<Record<TradeField | FillField, string[]>>;
  /** default timezone of naive timestamps */
  timezone: string;
  dateOrder: 'MDY' | 'DMY';
  /** commission column semantics */
  grossIncludesCommission?: boolean;
  /** only rows whose status matches are imported (fills) */
  statusFilter?: string[];
  /** If PnL column is already net (commission deducted), we add it back to get gross */
  pnlIsNet?: boolean;
}

export const PRESETS: ImportPreset[] = [
  {
    id: 'tradovate-performance',
    label: 'Tradovate – Performance-CSV',
    platform: 'Tradovate',
    mode: 'trades',
    timezone: 'Europe/Berlin',
    dateOrder: 'MDY',
    candidates: {
      contract: ['symbol', 'contract'],
      contracts: ['qty', 'quantity'],
      buyPrice: ['buyPrice', 'buy price'],
      sellPrice: ['sellPrice', 'sell price'],
      buyTime: ['boughtTimestamp', 'bought timestamp'],
      sellTime: ['soldTimestamp', 'sold timestamp'],
      grossPnl: ['pnl', 'p&l'],
      externalId: ['buyFillId']
    }
  },
  {
    id: 'tradovate-fills',
    label: 'Tradovate – Orders/Fills-CSV (FIFO)',
    platform: 'Tradovate',
    mode: 'fills',
    timezone: 'Europe/Berlin',
    dateOrder: 'MDY',
    statusFilter: ['filled', ''],
    candidates: {
      account: ['Account', 'account'],
      fillId: ['Fill ID', 'fillId', 'id', 'Order ID', 'orderId'],
      contract: ['Contract', 'contract', 'Symbol'],
      side: ['B/S', 'action', 'side', 'Buy/Sell'],
      qty: ['filledQty', 'Filled Qty', 'Quantity', 'qty'],
      price: ['avgPrice', 'Avg Fill Price', 'Price', 'price'],
      time: ['Fill Time', 'Timestamp', 'timestamp'],
      status: ['Status', 'status'],
      commission: ['commission', 'Commission']
    }
  },
  {
    id: 'rithmic-orders',
    label: 'Rithmic R|Trader Pro – Order History',
    platform: 'Rithmic R|Trader',
    mode: 'fills',
    timezone: 'America/Chicago',
    dateOrder: 'MDY',
    statusFilter: ['filled', 'complete', 'completed'],
    candidates: {
      account: ['Account'],
      fillId: ['Order Number', 'Order Id', 'Order ID'],
      contract: ['Symbol', 'Contract'],
      side: ['Buy/Sell', 'Side', 'B/S'],
      qty: ['Qty Filled', 'Filled Qty', 'Qty'],
      price: ['Avg Fill Price', 'Fill Price', 'Price'],
      time: ['Update Time', 'Fill Time', 'Create Time'],
      date: ['Date'],
      status: ['Status'],
      commission: ['Commission Fill Rate', 'Commission']
    }
  },
  {
    id: 'ninjatrader-trades',
    label: 'NinjaTrader – Trade Performance (Trades)',
    platform: 'NinjaTrader',
    mode: 'trades',
    timezone: 'Europe/Berlin',
    dateOrder: 'MDY',
    pnlIsNet: false,
    candidates: {
      account: ['Account'],
      externalId: ['Trade number', 'Trade #'],
      contract: ['Instrument'],
      direction: ['Market pos.', 'Market pos', 'Position'],
      contracts: ['Qty', 'Quantity'],
      entryPrice: ['Entry price'],
      exitPrice: ['Exit price'],
      entryTime: ['Entry time'],
      exitTime: ['Exit time'],
      grossPnl: ['Profit'],
      commission: ['Commission'],
      mae: ['MAE'],
      mfe: ['MFE']
    }
  },
  {
    id: 'projectx-trades',
    label: 'ProjectX / TopstepX – Trades-CSV',
    platform: 'ProjectX/TopstepX',
    mode: 'trades',
    timezone: 'America/New_York',
    dateOrder: 'MDY',
    candidates: {
      account: ['AccountName', 'Account'],
      externalId: ['Id', 'TradeId'],
      contract: ['ContractName', 'Contract', 'Symbol'],
      direction: ['Type', 'Side'],
      contracts: ['Size', 'Quantity'],
      entryPrice: ['EntryPrice'],
      exitPrice: ['ExitPrice'],
      entryTime: ['EnteredAt', 'EntryTime'],
      exitTime: ['ExitedAt', 'ExitTime'],
      grossPnl: ['PnL', 'Pnl'],
      fees: ['Fees'],
      commission: ['Commissions', 'Commission']
    }
  },
  {
    id: 'generic-trades',
    label: 'Generisch – Round-Trips',
    platform: 'sonstige',
    mode: 'trades',
    timezone: 'Europe/Berlin',
    dateOrder: 'DMY',
    candidates: {}
  },
  {
    id: 'generic-fills',
    label: 'Generisch – Fills (FIFO)',
    platform: 'sonstige',
    mode: 'fills',
    timezone: 'Europe/Berlin',
    dateOrder: 'DMY',
    candidates: {}
  }
];

export type Mapping = Partial<Record<string, string>>;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Auto-map preset candidates onto the actual CSV headers. */
export function autoMap(preset: ImportPreset, headers: string[]): Mapping {
  const out: Mapping = {};
  const byNorm = new Map(headers.map((h) => [norm(h), h]));
  for (const [field, cands] of Object.entries(preset.candidates)) {
    for (const c of cands ?? []) {
      const hit = byNorm.get(norm(c));
      if (hit) {
        out[field] = hit;
        break;
      }
    }
  }
  return out;
}
