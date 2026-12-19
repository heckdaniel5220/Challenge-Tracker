import { useSearchParams } from 'react-router-dom';
import { Volume2, VolumeX } from 'lucide-react';
import { PageHeader, Tabs } from '../components/ui';
import { useSettings, updateSettings } from '../state/settings';
import { CaseOpening } from '../components/indicator/CaseOpening';
import { Roulette } from '../components/indicator/Roulette';
import { Slot } from '../components/indicator/Slot';
import { Cracky } from '../components/indicator/Cracky';
import { Shell } from '../components/indicator/Shell';

type Tab = 'case' | 'roulette' | 'slot' | 'cracky' | 'shell';

export default function IndicatorPage() {
  const settings = useSettings();
  const soundOn = settings.caseSound !== false;
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = raw === 'roulette' || raw === 'slot' || raw === 'cracky' || raw === 'shell' ? raw : 'case';

  return (
    <div>
      <PageHeader
        title="Indikator"
        sub="Der zuverlässigste Indikator der Welt: Zufall per Web Crypto (crypto.getRandomValues)."
        actions={
          <button className="btn" onClick={() => updateSettings({ caseSound: !soundOn })} title="Sound">
            {soundOn ? <Volume2 size={15} className="mr-1.5 inline" /> : <VolumeX size={15} className="mr-1.5 inline" />}
            Sound {soundOn ? 'an' : 'aus'}
          </button>
        }
      />
      <div className="mb-4">
        <Tabs<Tab>
          tabs={[
            { value: 'case', label: 'Case-Opening' },
            { value: 'roulette', label: 'Roulette' },
            { value: 'slot', label: 'Slot-Maschine' },
            { value: 'cracky', label: 'Cracky' },
            { value: 'shell', label: 'Magische Miesmuschel' }
          ]}
          value={tab}
          onChange={(v) => setParams(v === 'case' ? {} : { tab: v }, { replace: true })}
        />
      </div>
      {tab === 'case' && <CaseOpening soundOn={soundOn} />}
      {tab === 'roulette' && <Roulette soundOn={soundOn} />}
      {tab === 'slot' && <Slot soundOn={soundOn} />}
      {tab === 'cracky' && <Cracky soundOn={soundOn} />}
      {tab === 'shell' && <Shell soundOn={soundOn} />}
    </div>
  );
}
