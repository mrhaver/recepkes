import { useEffect, useState } from 'react';
import { ChevronLeft, Tag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { WINKELS } from '../../supabase/functions/_shared/aanbiedingen';
import { bewaarAanbiedingInstellingen, leesAanbiedingInstellingen, type AanbiedingInstellingen } from '../lib/aanbiedingen';
import { useHouseholdId } from '../lib/auth';
import { t } from '../i18n';

/** Aanbiedingen aan of uit, en bij welke winkels (niets aangevinkt = alle). Geldt voor het hele huishouden. */
export default function Page() {
  const householdId = useHouseholdId();
  const navigate = useNavigate();
  const [inst, setInst] = useState<AanbiedingInstellingen | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    leesAanbiedingInstellingen(householdId).then(setInst, (e) => setError((e as Error).message));
  }, [householdId]);

  // Meteen bewaren; lukt het niet, dan terug naar hoe het was
  async function zet(nieuw: AanbiedingInstellingen) {
    const oud = inst;
    setInst(nieuw);
    setError(null);
    try {
      await bewaarAanbiedingInstellingen(householdId, nieuw);
    } catch (e) {
      setInst(oud);
      setError((e as Error).message);
    }
  }

  return (
    <main className="page">
      <header className="row between">
        <button className="link" onClick={() => navigate(-1)}>
          <ChevronLeft size={20} /> {t('Terug')}
        </button>
      </header>
      <h1>{t('Aanbiedingen')}</h1>
      {error && <p className="error">{error}</p>}
      {inst && (
        <>
          <section className="card stack">
            <label className="row check-row">
              <input type="checkbox" checked={inst.aan} onChange={(e) => zet({ ...inst, aan: e.target.checked })} />
              <Tag size={18} /> <span className="check-label">{t('Aanbiedingen tonen')}</span>
            </label>
            <p className="muted small">{t('Op de boodschappenlijst en als je er Chefke naar vraagt. Dit geldt voor je hele huishouden.')}</p>
          </section>
          {inst.aan && (
            <section className="card stack">
              <h3>{t('Winkels')}</h3>
              <p className="muted small">{inst.winkels.length ? t('Je ziet alleen de aangevinkte winkels.') : t('Niets aangevinkt: je ziet alle winkels.')}</p>
              {Object.entries(WINKELS).map(([id, naam]) => (
                <label key={id} className="row check-row">
                  <input
                    type="checkbox"
                    checked={inst.winkels.includes(id)}
                    onChange={(e) => zet({ ...inst, winkels: e.target.checked ? [...inst.winkels, id] : inst.winkels.filter((w) => w !== id) })}
                  />
                  <span className="check-label">{naam}</span>
                </label>
              ))}
              {inst.winkels.length > 0 && <button type="button" onClick={() => zet({ ...inst, winkels: [] })}>{t('Alle winkels')}</button>}
            </section>
          )}
          <p className="muted small">
            {t('Aanbiedingen via')} <a href="https://www.prijsprofeet.nl" target="_blank" rel="noreferrer">PrijsProfeet</a>
          </p>
        </>
      )}
    </main>
  );
}
