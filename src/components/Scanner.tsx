import { useEffect, useRef, useState } from 'react';
import { Image, X } from 'lucide-react';
import type { CodeSoort } from '../lib/kaarten';
import { t } from '../i18n';

export interface ScanResultaat {
  nummer: string;
  format: Exclude<CodeSoort, 'auto' | 'tekst'>;
}

// Namen van de formaten in BarcodeDetector (browser) en in ZXing (terugval, o.a. op de iPhone)
const VAN_DETECTOR: Record<string, ScanResultaat['format']> = {
  ean_13: 'ean13', ean_8: 'ean8', upc_a: 'upc', code_128: 'code128', code_39: 'code39', itf: 'itf', qr_code: 'qr',
};
const VAN_ZXING: Record<string, ScanResultaat['format']> = {
  EAN_13: 'ean13', EAN_8: 'ean8', UPC_A: 'upc', CODE_128: 'code128', CODE_39: 'code39', ITF: 'itf', QR_CODE: 'qr',
};

interface Detector {
  detect(bron: CanvasImageSource): Promise<{ rawValue: string; format: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };
  }
}

async function zxingFormat(): Promise<(code: number) => ScanResultaat['format'] | undefined> {
  const { BarcodeFormat } = await import('@zxing/library');
  return (code) => VAN_ZXING[BarcodeFormat[code]];
}

/** Code lezen uit een foto (werkt overal, ook als de camera in de browser niet mag). */
export async function leesFoto(bestand: File): Promise<ScanResultaat | null> {
  const url = URL.createObjectURL(bestand);
  try {
    if (window.BarcodeDetector) {
      const img = new window.Image();
      img.src = url;
      await img.decode();
      const [r] = await new window.BarcodeDetector({ formats: Object.keys(VAN_DETECTOR) }).detect(img);
      if (r && VAN_DETECTOR[r.format]) return { nummer: r.rawValue, format: VAN_DETECTOR[r.format] };
    }
    const [{ BrowserMultiFormatReader }, naarFormat] = await Promise.all([import('@zxing/browser'), zxingFormat()]);
    const r = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
    const format = naarFormat(r.getBarcodeFormat());
    return format ? { nummer: r.getText(), format } : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Camera open en wachten tot er een streepjescode of QR-code in beeld komt. */
export function Scanner({ onGevonden, onSluiten }: { onGevonden: (r: ScanResultaat) => void; onSluiten: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);

  useEffect(() => {
    let klaar = false;
    let stream: MediaStream | null = null;
    let stop: (() => void) | null = null;
    const gevonden = (r: ScanResultaat) => {
      if (klaar) return;
      klaar = true;
      navigator.vibrate?.(30);
      onGevonden(r);
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('geen camera');
        if (window.BarcodeDetector) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
          if (!video.current) return;
          video.current.srcObject = stream;
          await video.current.play();
          const detector = new window.BarcodeDetector({ formats: Object.keys(VAN_DETECTOR) });
          const kijk = async () => {
            if (klaar || !video.current) return;
            try {
              const [r] = await detector.detect(video.current);
              if (r && VAN_DETECTOR[r.format]) return gevonden({ nummer: r.rawValue, format: VAN_DETECTOR[r.format] });
            } catch {
              /* volgend beeld */
            }
            setTimeout(kijk, 150);
          };
          kijk();
        } else {
          const [{ BrowserMultiFormatReader }, naarFormat] = await Promise.all([import('@zxing/browser'), zxingFormat()]);
          if (!video.current) return;
          const controls = await new BrowserMultiFormatReader().decodeFromConstraints(
            { video: { facingMode: 'environment' }, audio: false },
            video.current,
            (r) => {
              const format = r && naarFormat(r.getBarcodeFormat());
              if (r && format) gevonden({ nummer: r.getText(), format });
            },
          );
          stop = () => controls.stop();
          if (klaar) stop();
        }
      } catch {
        setFout(t('De camera kan niet open. Geef de app toestemming voor de camera, of kies hieronder een foto van de kaart.'));
      }
    })();
    return () => {
      klaar = true;
      stop?.();
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [onGevonden]);

  async function foto(bestand?: File) {
    if (!bestand) return;
    setBezig(true);
    const r = await leesFoto(bestand);
    setBezig(false);
    if (r) onGevonden(r);
    else setFout(t('Op deze foto vinden we geen code. Probeer het van wat dichterbij, recht van boven en zonder schittering.'));
  }

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label={t('Kaart scannen')}>
      <div className="scanner-beeld">
        <video ref={video} playsInline muted />
        <div className="scanner-kader" aria-hidden="true" />
        <button className="icon scanner-dicht" onClick={onSluiten} aria-label={t('Sluiten')}><X size={22} /></button>
      </div>
      <div className="scanner-onder">
        {fout ? <p role="alert">{fout}</p> : <p>{t('Houd de streepjescode of QR-code van je kaart in het kader.')}</p>}
        <label className="button">
          <Image size={18} /> {bezig ? t('Even kijken…') : t('Foto van de kaart kiezen')}
          <input type="file" accept="image/*" hidden onChange={(e) => foto(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}
