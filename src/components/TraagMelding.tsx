import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { t } from '../i18n';
import { isStandalone } from '../lib/install';
import { herstart, isTraag } from '../lib/traag';

/** Melding als het laden langer dan 10 seconden duurt: vraag om de app opnieuw op te starten. */
export function TraagMelding() {
  const [traag, setTraag] = useState(false);
  const [weg, setWeg] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setTraag(isTraag()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!traag || weg) return null;
  return (
    <div className="card traag-melding" role="alert">
      <strong>{t('Het laden duurt wel erg lang.')}</strong>
      <p className="small">
        {isStandalone()
          ? t('Start de app opnieuw: tik op de knop hieronder. Helpt dat niet, veeg de app dan helemaal weg en open hem weer.')
          : t('Laad de pagina opnieuw met de knop hieronder.')}
      </p>
      <div className="row">
        <button className="primary" onClick={herstart}><RefreshCw size={18} /> {t('Opnieuw starten')}</button>
        <button onClick={() => setWeg(true)}>{t('Wachten')}</button>
      </div>
    </div>
  );
}
