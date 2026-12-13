import { useAccountStats, useData } from '../state/data';
import { useFiltered } from '../state/filters';
import { FilterBar } from '../components/FilterBar';
import { Card, PageHeader } from '../components/ui';
import { RiskTable } from '../components/RiskTable';
import { isActive } from '../lib/calc/metrics';

export default function RiskPage() {
  const d = useData();
  const stats = useAccountStats(d);
  const f = useFiltered(d);
  const rows = f.accounts.filter(isActive).map((a) => stats.get(a.id)!).filter(Boolean);
  const red = rows.filter((r) => r.risk === 'red').length;
  return (
    <div>
      <PageHeader title="Risiko" sub={`${rows.length} aktive Accounts · ${red} rot`} />
      <FilterBar d={d} show={['person', 'firm', 'type', 'platform', 'tags', 'copier']} />
      <Card bodyClass="p-0">
        <RiskTable stats={rows} d={d} />
      </Card>
      <div className="mt-3 space-y-1 text-xs text-muted">
        <p>Ampel Rot: Drawdown-Puffer &lt; 25 % des Max-Drawdowns, Consistency-Regel verletzt oder Liquidation erreicht. Gelb: Puffer &lt; 50 % oder &gt; 50 % des Daily Loss Limits heute verbraucht.</p>
        <p>Punkte/Ticks = Abstand zum Liquidation-Level bei 1 Kontrakt. Liquidation-Level: Static = Start − DD; EOD = höchste Tagesschluss-Balance − DD; Intraday = höchste Balance (inkl. MFE, falls importiert) − DD; jeweils gedeckelt durch den Trailing-Lock.</p>
        <p>Payout-Balance = Balance nach Abzug bereits ausgezahlter Payouts. „Max. Payout jetzt“ = min(Cap, Balance − Start − Buffer); netto nach Payout-Split der Firma.</p>
      </div>
    </div>
  );
}
