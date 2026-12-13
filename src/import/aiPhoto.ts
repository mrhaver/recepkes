import type { AiQuota } from '../lib/api';
import type { RecipeDraft } from './types';
import { aiRecipeToDraft, invokeAi } from './aiInvoke';
import { t } from '../i18n';

export { AiImportError } from './aiInvoke';

/** Foto verkleinen naar max 1568px (meer helpt de AI niet) en als JPEG base64 teruggeven. */
export async function toJpegBase64(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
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
