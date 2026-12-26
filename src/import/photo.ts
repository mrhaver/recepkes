import { Camera } from 'lucide-react';
import type { RecipeDraft, RecipeImporter } from './types';
import { parseRecipeText } from './parseRecipeText';
import { aiRecipeFromPdf, aiRecipeFromPhotos, AiImportError, isPdf } from './aiPhoto';
import { matchExisting } from './matchIngredients';
import { listIngredients } from '../lib/api';
import { plural, t } from '../i18n';
import { gebruik } from '../lib/analytics';

/**
 * Foto voorbereiden voor tekstherkenning: juiste kant op, niet te groot/klein,
 * grijstinten en contrast oprekken (helpt bij schaduw en vergeeld papier).
 */
async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = longest > 2400 ? 2400 / longest : longest < 1200 ? 1200 / longest : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    d[i] = g;
    hist[g | 0]++;
  }
  const total = d.length / 4;
  // Donkere modus (lichte tekst op donker): omkeren, tekstherkenning werkt beter met donker op licht
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  if (sum / total < 110) {
    for (let i = 0; i < d.length; i += 4) d[i] = 255 - d[i];
    hist.reverse();
  }
  // Contrast oprekken tussen het 2e en 98e percentiel
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) if ((acc += hist[v]) > total * 0.02) { lo = v; break; }
  acc = 0;
  for (let v = 255; v >= 0; v--) if ((acc += hist[v]) > total * 0.02) { hi = v; break; }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / range));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Tekst uit één of meer foto's halen (bv. recept over twee pagina's). */
export async function recognizeText(files: File[], onProgress?: (fraction: number, label: string) => void): Promise<string> {
  onProgress?.(0, t('Tekstherkenning laden…'));
  const { createWorker } = await import('tesseract.js');
  let current = 0;
  const worker = await createWorker('nld', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') {
        const label = files.length > 1 ? t('Foto {n} van {total} lezen…', { n: current + 1, total: files.length }) : t('Tekst lezen…');
        onProgress?.((current + m.progress) / files.length, label);
      } else if (current === 0 && m.status.startsWith('loading')) {
        onProgress?.(0, t('Tekstherkenning laden (eerste keer kan even duren)…'));
      }
    },
  });
  try {
    const parts: string[] = [];
    for (current = 0; current < files.length; current++) {
      const canvas = await prepareImage(files[current]);
      const { data } = await worker.recognize(canvas);
      parts.push(data.text);
    }
    onProgress?.(1, 'Klaar');
    return parts.join('\n');
  } finally {
    await worker.terminate();
  }
}

/** Recept uit een PDF. Zonder Chefke (offline) kan dat niet. */
async function pdfRecipe(file: File, onProgress?: (fraction: number, label: string) => void): Promise<RecipeDraft> {
  gebruik('Recept uit PDF');
  if (!navigator.onLine) throw new Error(t('Een PDF inlezen kan alleen met internet.'));
  const { draft, others } = await aiRecipeFromPdf(file, onProgress);
  const known = await listIngredients().catch(() => []);
  draft.ingredients = matchExisting(draft.ingredients, known).map((i, n) => ({ ...i, existing: i.existing || draft.ingredients[n].existing }));
  const meer = others.length ? ' ' + t('Er staan meer recepten in dit document; die zijn niet ingelezen: {lijst}.', { lijst: others.join(', ') }) : '';
  return { ...draft, notice: t('Ingelezen door Chefke. Controleer alles even voor je opslaat.') + meer };
}

/** Gratis tekstherkenning op de telefoon zelf (ook offline). */
async function ocrRecipe(files: File[], onProgress?: (fraction: number, label: string) => void): Promise<RecipeDraft> {
  const text = await recognizeText(files, onProgress);
  if (text.replace(/\s/g, '').length < 15) {
    throw new Error(t('Er is (bijna) geen tekst gevonden. Probeer een scherpere foto, recht van boven en met goed licht.'));
  }
  const draft = parseRecipeText(text);
  const known = await listIngredients().catch(() => []);
  return { ...draft, ingredients: matchExisting(draft.ingredients, known), rawText: text };
}

export const photoImporter: RecipeImporter = {
  id: 'photo',
  label: t('Van foto of PDF'),
  description: t('Maak of kies een foto, screenshot of PDF van een recept. Chefke leest het uit en koppelt de ingrediënten aan je lijst.'),
  icon: Camera,
  input: 'image',
  async run(input, onProgress) {
    const files = Array.isArray(input) ? input : input instanceof File ? [input] : [];
    if (!files.length) throw new Error(t('Geen foto gekozen'));
    const pdf = files.find(isPdf);
    if (pdf) return pdfRecipe(pdf, onProgress);
    gebruik('Recept van foto');

    if (!navigator.onLine) {
      const draft = await ocrRecipe(files, onProgress);
      return { ...draft, notice: t('Je bent offline, dus de tekst is op je telefoon gelezen. Controleer alles even: tekstherkenning maakt soms foutjes.') };
    }
    try {
      const { draft, quota } = await aiRecipeFromPhotos(files, onProgress);
      const known = await listIngredients().catch(() => []);
      draft.ingredients = matchExisting(draft.ingredients, known).map((i, n) => ({ ...i, existing: i.existing || draft.ingredients[n].existing }));
      const left = quota?.remaining != null ? ' ' + plural(quota.remaining, 'Je huishouden kan vandaag nog {n} foto laten lezen.', "Je huishouden kan vandaag nog {n} foto's laten lezen.") : '';
      return { ...draft, notice: t('Ingelezen door Chefke. Controleer alles even voor je opslaat.') + left };
    } catch (e) {
      if (e instanceof AiImportError && e.code === 'no_recipe') throw e;
      // Limiet bereikt: stoppen. Geen tekstherkenning als vervanger; het recept kan wel met de hand.
      if (e instanceof AiImportError && e.code === 'limit') throw new AiImportError(`${e.message} ${t('Je kunt het recept wel zelf invoeren.')}`, 'limit');
      const reason = t('Chefke was niet beschikbaar, daarom is de tekst op je telefoon gelezen.');
      console.warn('AI-import mislukt, terugval op tekstherkenning', e);
      const draft = await ocrRecipe(files, onProgress);
      return { ...draft, notice: `${reason} ${t('Controleer alles even: tekstherkenning maakt soms foutjes.')}` };
    }
  },
};
