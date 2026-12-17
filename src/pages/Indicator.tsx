import { useSearchParams } from 'react-router-dom';
import { Volume2, VolumeX } from 'lucide-react';
import { PageHeader, Tabs } from '../components/ui';
import { useSettings, updateSettings } from '../state/settings';
import { CaseOpening } from '../components/indicator/CaseOpening';
import { Roulette } from '../components/indicator/Roulette';

type Tab = 'case' | 'roulette';

export default function IndicatorPage() {
  const settings = useSettings();
  const soundOn = settings.caseSound !== false;
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'roulette' ? 'roulette' : 'case';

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
            { value: 'roulette', label: 'Roulette' }
          ]}
          value={tab}
          onChange={(v) => setParams(v === 'case' ? {} : { tab: v }, { replace: true })}
        />
      </div>
      {tab === 'case' ? <CaseOpening soundOn={soundOn} /> : <Roulette soundOn={soundOn} />}
    </div>
  );
}
