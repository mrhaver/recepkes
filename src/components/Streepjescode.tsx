import { useEffect, useRef, useState } from 'react';
import { schoonNummer, type CodeSoort } from '../lib/kaarten';
import { t } from '../i18n';

const JSBARCODE: Record<string, string> = { ean13: 'EAN13', ean8: 'EAN8', upc: 'UPC', code128: 'CODE128', code39: 'CODE39', itf: 'ITF' };

/**
 * Streepjescode of QR-code van een kaart, zo groot en scherp mogelijk (SVG). De bibliotheken worden pas geladen
 * als er echt een code getoond wordt. Lukt het tekenen niet, dan staat er een korte uitleg.
 */
export function Streepjescode({ nummer, format, klein = false }: { nummer: string; format: Exclude<CodeSoort, 'auto'>; klein?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [fout, setFout] = useState(false);
  const waarde = schoonNummer(nummer, format);

  useEffect(() => {
    let weg = false;
    setFout(false);
    setQr(null);
    if (!waarde || format === 'tekst') return;
    if (format === 'qr') {
      import('qrcode')
        .then((m) => m.toString(waarde, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }))
        .then((s) => !weg && setQr(s))
        .catch(() => !weg && setFout(true));
    } else {
      import('jsbarcode')
        .then(({ default: JsBarcode }) => {
          if (weg || !svg.current) return;
          JsBarcode(svg.current, waarde, {
            format: JSBARCODE[format],
            displayValue: false,
            margin: 12,
            height: klein ? 60 : 110,
            width: 2,
            background: '#ffffff',
            lineColor: '#000000',
          });
        })
        .catch(() => !weg && setFout(true));
    }
    return () => {
      weg = true;
    };
  }, [waarde, format, klein]);

  if (!waarde) return null;
  if (format === 'tekst') return null;
  if (fout) return <p className="muted small code-fout">{t('Deze code kan niet getekend worden. Kijk het nummer en de soort code na.')}</p>;
  if (format === 'qr') {
    return qr ? <div className={`qr-code${klein ? ' klein' : ''}`} role="img" aria-label={t('QR-code')} dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="code-laden" />;
  }
  return <svg ref={svg} className={`streepjescode${klein ? ' klein' : ''}`} role="img" aria-label={t('Streepjescode')} />;
}
