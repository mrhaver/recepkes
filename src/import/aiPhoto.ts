import type { AiQuota } from '../lib/api';
import type { RecipeDraft } from './types';
import { aiRecipeToDraft, invokeAi } from './aiInvoke';
import { t } from '../i18n';

export { AiImportError } from './aiInvoke';

/** Foto verkleinen naar max 1568px (voor recepten helpt meer niet) en als JPEG base64 teruggeven. */
export async function toJpegBase64(file: File, max = 1568): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const MAX_PDF_BYTES = 8 * 1024 * 1024;

export const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error(t('Ik kon dit bestand niet openen.')));
    reader.readAsDataURL(file);
  });

export async function aiRecipeFromPdf(
  file: File,
  onProgress?: (fraction: number, label: string) => void,
): Promise<{ draft: RecipeDraft; quota: AiQuota | null; others: string[] }> {
  if (file.size > MAX_PDF_BYTES) throw new Error(t('Deze PDF is te groot (hooguit 8 MB).'));
  onProgress?.(0.1, t('Document voorbereiden…'));
  const pdf = await toBase64(file);
  const { recipe, quota } = await invokeAi('recipe-from-photo', { pdf }, t('Chefke zoekt een recept in het document…'), onProgress);
  return { draft: aiRecipeToDraft(recipe), quota, others: recipe.other_recipes ?? [] };
}

export async function aiRecipeFromPhotos(
  files: File[],
  onProgress?: (fraction: number, label: string) => void,
): Promise<{ draft: RecipeDraft; quota: AiQuota | null }> {
  onProgress?.(0.1, t("Foto's voorbereiden…"));
  const images = await Promise.all(files.slice(0, 4).map(async (f) => ({ media_type: 'image/jpeg', data: await toJpegBase64(f) })));
  const { recipe, quota } = await invokeAi('recipe-from-photo', { images }, t('Chefke leest het recept…'), onProgress);
  return { draft: aiRecipeToDraft(recipe), quota };
}
