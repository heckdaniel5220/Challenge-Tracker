import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { VaultProvider, useVault } from './state/vault';
import { FilterProvider } from './state/filters';
import { LockScreen } from './components/LockScreen';
import { useSettings } from './state/settings';
import { daysBetween, todayBerlin } from './lib/calc/time';
import Dashboard from './pages/Dashboard';
import RiskPage from './pages/Risk';
import AccountsPage from './pages/Accounts';
import AccountDetail from './pages/AccountDetail';
import FirmsPage from './pages/Firms';
import TradesPage from './pages/Trades';
import CashflowsPage from './pages/Cashflows';
import ImportPage from './pages/Import';
import HedgesPage from './pages/Hedges';
import CopierPage from './pages/Copier';
import SubscriptionsPage from './pages/Subscriptions';
import InstrumentsPage from './pages/Instruments';
import SettingsPage from './pages/Settings';
import PersonsPage from './pages/Persons';
import { ensureInstruments } from './db/db';

const NAV = [
  { to: '/', label: 'Dashboard', icon: '◧' },
  { to: '/risk', label: 'Risiko', icon: '⚠' },
  { to: '/persons', label: 'Personen', icon: '☺' },
  { to: '/accounts', label: 'Accounts', icon: '▤' },
  { to: '/firms', label: 'Firmen', icon: '⌂' },
  { to: '/trades', label: 'Trade-Journal', icon: '≡' },
  { to: '/cashflows', label: 'Cashflows', icon: '$' },
  { to: '/import', label: 'Import', icon: '⇪' },
  { to: '/hedges', label: 'Hedges', icon: '⇅' },
  { to: '/copier', label: 'Copier', icon: '⧉' },
  { to: '/subscriptions', label: 'Abos', icon: '↻' },
  { to: '/instruments', label: 'Instrumente', icon: '⌗' },
  { to: '/settings', label: 'Einstellungen', icon: '⚙' }
];

function Shell() {
  const v = useVault();
  const settings = useSettings();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);
  useEffect(() => {
    void ensureInstruments();
  }, []);

  if (v.status === 'loading') return <div className="p-8 text-muted">Lade …</div>;
  if (v.status !== 'unlocked') return <LockScreen />;

  const backupAge = settings.lastBackupAt ? daysBetween(settings.lastBackupAt.slice(0, 10), todayBerlin()) : null;
  const backupWarn = backupAge === null || backupAge > 7;

  return (
    <div className="flex min-h-full">
      <aside className={`fixed inset-y-0 left-0 z-40 w-56 shrink-0 border-r border-line bg-panel transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${menu ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-2 px-4 py-4">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} className="h-7 w-7" alt="" />
          <span className="font-semibold">Prop Ledger</span>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) => `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-panel2 hover:text-fg'}`}
            >
              <span className="w-4 text-center">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="absolute bottom-0 w-full p-3">
          <button className="btn w-full" onClick={v.lock}>
            🔒 Sperren
          </button>
        </div>
      </aside>
      {menu && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenu(false)} />}
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-bg/90 px-4 py-2 backdrop-blur lg:hidden">
          <button className="btn btn-sm" onClick={() => setMenu(true)}>
            ☰
          </button>
          <span className="font-semibold">Prop Ledger</span>
        </div>
        {backupWarn && (
          <div className="border-b border-warn/40 bg-warn/10 px-4 py-2 text-sm text-warn">
            {backupAge === null ? 'Noch kein Backup erstellt.' : `Letztes Backup vor ${backupAge} Tagen.`}{' '}
            <NavLink to="/settings" className="underline">
              Jetzt sichern
            </NavLink>
          </div>
        )}
        <main className="mx-auto max-w-[1600px] p-3 sm:p-5">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/risk" element={<RiskPage />} />
            <Route path="/persons" element={<PersonsPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/accounts/:id" element={<AccountDetail />} />
            <Route path="/firms" element={<FirmsPage />} />
            <Route path="/trades" element={<TradesPage />} />
            <Route path="/cashflows" element={<CashflowsPage />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/hedges" element={<HedgesPage />} />
            <Route path="/copier" element={<CopierPage />} />
            <Route path="/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/instruments" element={<InstrumentsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <VaultProvider>
      <FilterProvider>
        <Shell />
      </FilterProvider>
    </VaultProvider>
  );
}
