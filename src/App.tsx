import { useEffect, useMemo, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
import ChallengeTypesPage from './pages/ChallengeTypes';
import TradesPage from './pages/Trades';
import CashflowsPage from './pages/Cashflows';
import ImportPage from './pages/Import';
import CopierPage from './pages/Copier';
import SubscriptionsPage from './pages/Subscriptions';
import InstrumentsPage from './pages/Instruments';
import SettingsPage from './pages/Settings';
import PersonsPage from './pages/Persons';
import PersonDetailPage from './pages/PersonDetail';
import IndicatorPage from './pages/Indicator';
import LiveTrendPage from './pages/LiveTrend';
import { ensureInstruments } from './db/db';
import { Wordmark } from './components/Logo';
import { ProfileDot } from './components/ProfilePicker';
import { activeProfile, ensureRegistry } from './lib/profiles';
import { Building2, Copy, LayoutDashboard, List, Lock, Menu, RefreshCw, Settings, ShieldAlert, Upload, Users, Wallet, Hash, Layers, LayoutTemplate, Dices, ArrowLeftRight, Activity } from 'lucide-react';

const NAV = [
  { group: 'Übersicht', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/persons', label: 'Kunden', icon: Users },
    { to: '/risk', label: 'Risiko', icon: ShieldAlert },
    { to: '/trend', label: 'Live-Trend', icon: Activity },
    { to: '/indicator', label: 'Indikator', icon: Dices }
  ] },
  { group: 'Daten', items: [
    { to: '/accounts', label: 'Accounts', icon: Layers },
    { to: '/challenge-types', label: 'Challenge-Typen', icon: LayoutTemplate },
    { to: '/firms', label: 'Firmen', icon: Building2 },
    { to: '/trades', label: 'Trade-Journal', icon: List },
    { to: '/cashflows', label: 'Cashflows', icon: Wallet },
    { to: '/import', label: 'Import', icon: Upload }
  ] },
  { group: 'Gruppen', items: [
    { to: '/copier', label: 'Copier', icon: Copy },
    { to: '/subscriptions', label: 'Abos', icon: RefreshCw }
  ] },
  { group: 'System', items: [
    { to: '/instruments', label: 'Instrumente', icon: Hash },
    { to: '/settings', label: 'Einstellungen', icon: Settings }
  ] }
];

function Shell() {
  const v = useVault();
  const settings = useSettings();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);
  useEffect(() => {
    void ensureInstruments();
    ensureRegistry();
  }, []);

  const [profileRev, setProfileRev] = useState(0);
  useEffect(() => {
    const h = () => setProfileRev((r) => r + 1);
    window.addEventListener('pl-profile-changed', h);
    return () => window.removeEventListener('pl-profile-changed', h);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const profile = useMemo(() => activeProfile(), [profileRev]);
  if (v.status === 'loading') return <div className="p-8 text-muted">Lade …</div>;
  if (v.status !== 'unlocked') return <LockScreen />;

  const backupAge = settings.lastBackupAt ? daysBetween(settings.lastBackupAt.slice(0, 10), todayBerlin()) : null;
  const backupWarn = backupAge === null || backupAge > 7;

  return (
    <div className="flex min-h-full">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-56 shrink-0 flex-col border-r border-line bg-bg transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${menu ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-14 items-center border-b border-line px-4">
          <Wordmark />
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {NAV.map((g) => (
            <div key={g.group} className="mb-4">
              <div className="px-2.5 pb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted/70">{g.group}</div>
              {g.items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    `relative flex items-center gap-2.5 rounded px-2.5 py-[7px] text-[13px] transition-colors ${isActive ? 'bg-panel2 text-fg before:absolute before:inset-y-1.5 before:-left-2 before:w-[2px] before:bg-fg' : 'text-muted hover:bg-panel2/60 hover:text-fg'}`
                  }
                >
                  <n.icon size={15} strokeWidth={1.75} />
                  {n.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="mb-2 flex items-center gap-2 px-1 text-[12.5px]" title="Aktiver Zugang">
            <ProfileDot color={profile.color} size={8} />
            <span className="truncate text-fg">{profile.name}</span>
          </div>
          <div className="flex gap-1.5">
            <button className="btn flex-1 justify-start text-muted hover:text-fg" onClick={v.lock}>
              <Lock size={14} strokeWidth={1.75} /> Sperren
            </button>
            <button className="btn text-muted hover:text-fg" onClick={v.lock} title="Zugang wechseln" aria-label="Zugang wechseln">
              <ArrowLeftRight size={14} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </aside>
      {menu && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenu(false)} />}
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 flex h-12 items-center gap-3 border-b border-line bg-bg/90 px-3 backdrop-blur lg:hidden">
          <button className="btn btn-sm" onClick={() => setMenu(true)} aria-label="Menü">
            <Menu size={16} />
          </button>
          <Wordmark />
        </div>
        {backupWarn && (
          <div className="flex items-center gap-2 border-b border-line px-5 py-2 text-[12px] text-muted">
            <span className="inline-block h-1.5 w-1.5 bg-warn" />
            {backupAge === null ? 'Noch kein Backup erstellt.' : `Letztes Backup vor ${backupAge} Tagen.`}
            <NavLink to="/settings" className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg">
              Jetzt sichern
            </NavLink>
          </div>
        )}
        <main className="mx-auto max-w-[1640px] px-3 py-5 sm:px-6 sm:py-7">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/risk" element={<RiskPage />} />
            <Route path="/persons" element={<PersonsPage />} />
            <Route path="/persons/:id" element={<PersonDetailPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/accounts/:id" element={<AccountDetail />} />
            <Route path="/firms" element={<FirmsPage />} />
            <Route path="/challenge-types" element={<ChallengeTypesPage />} />
            <Route path="/trades" element={<TradesPage />} />
            <Route path="/cashflows" element={<CashflowsPage />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/copier" element={<CopierPage />} />
            <Route path="/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/instruments" element={<InstrumentsPage />} />
            <Route path="/trend" element={<LiveTrendPage />} />
            <Route path="/indicator" element={<IndicatorPage />} />
            <Route path="/case" element={<Navigate to="/indicator" replace />} />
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
