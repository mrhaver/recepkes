import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import type { Beoordeling as Data } from '../lib/api';
import { plural, t } from '../i18n';

export const toonCijfer = (n: number | null | undefined) => (n == null ? '–' : Number(n).toFixed(1).replace('.', ','));

/** Cijfer geven (1-10) en de gemiddelden van je huishouden en van iedereen zien. Nog eens op je cijfer tikken haalt het weg. */
export function Beoordeling({ haal, zet }: { haal: () => Promise<Data>; zet: (cijfer: number | null) => Promise<Data> }) {
  const [data, setData] = useState<Data | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  useEffect(() => {
    haal().then(setData, (e) => setFout((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function kies(n: number) {
    if (bezig) return;
    const nieuw = data?.mijn === n ? null : n;
    setBezig(true);
    setFout(null);
    if (data) setData({ ...data, mijn: nieuw });
    try {
      setData(await zet(nieuw));
    } catch (e) {
      setFout((e as Error).message);
    } finally {
      setBezig(false);
    }
  }

  return (
    <section className="card stack beoordeling">
      <h2><Star size={18} /> {t('Beoordeling')}</h2>
      <div className="cijfers" role="radiogroup" aria-label={t('Jouw cijfer')}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={data?.mijn === n}
            className={data?.mijn === n ? 'cijfer gekozen' : data?.mijn != null && n < data.mijn ? 'cijfer onder' : 'cijfer'}
            onClick={() => kies(n)}
            disabled={!data}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="muted small">
        {data?.mijn != null ? t('Jouw cijfer: {n}. Tik nog eens om het weg te halen.', { n: data.mijn }) : t('Geef dit recept een cijfer van 1 tot 10.')}
      </p>
      {data && (
        <div className="gemiddelden">
          <div>
            <span className="gemiddeld-getal">{toonCijfer(data.huishouden_gemiddelde)}</span>
            <span className="muted small">{t('Jullie huishouden')} · {plural(data.huishouden_aantal, '{n} cijfer', '{n} cijfers')}</span>
          </div>
          <div>
            <span className="gemiddeld-getal">{toonCijfer(data.iedereen_gemiddelde)}</span>
            <span className="muted small">{t('Iedereen')} · {plural(data.iedereen_aantal, '{n} cijfer', '{n} cijfers')}</span>
          </div>
        </div>
      )}
      {fout && <p className="error">{fout}</p>}
    </section>
  );
}
