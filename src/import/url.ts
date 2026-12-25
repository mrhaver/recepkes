import { Link } from 'lucide-react';
import type { RecipeDraft, RecipeImporter } from './types';
import { aiRecipeToDraft, AiImportError, invokeAi } from './aiInvoke';
import { matchExisting } from './matchIngredients';
import { listIngredients } from '../lib/api';
import { plural, t } from '../i18n';
import { gebruik } from '../lib/analytics';

/**
 * Snelle controle op de telefoon, zodat rare invoer meteen een duidelijke melding geeft.
 * De Edge Function controleert daarna nog eens grondig.
 */
export function cleanUrlInput(raw: string): string {
  let s = raw.trim();
  if (!s) throw new Error(t('Plak eerst een link.'));
  const found = s.match(/https?:\/\/[^\s<>"]+/i);
  if (found && /\s/.test(s)) s = found[0]; // "Bekijk dit recept! https://…"
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    throw new Error(t('Dit is geen geldige link. Kopieer de link van de pagina en plak hem hier.'));
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(t('Alleen links die met http:// of https:// beginnen worden ondersteund.'));
  if (!/^([a-z0-9-]+\.)+([a-z]{2,}|xn--[a-z0-9-]+)\.?$/i.test(url.hostname)) {
    throw new Error(t('"{host}" is geen geldig websiteadres.', { host: url.hostname }));
  }
  return url.toString();
}


export const urlImporter: RecipeImporter = {
  id: 'url',
  label: t('Van link'),
  description: t('Plak een link naar een recept op een website of Instagram. Chefke haalt het recept op.'),
  icon: Link,
  input: 'url',
  async run(input, onProgress) {
    gebruik('Recept van link');
    const url = cleanUrlInput(typeof input === 'string' ? input : '');
    onProgress?.(0.1, t('Pagina ophalen…'));
    let draft: RecipeDraft;
    let notice: string;
    try {
      // De server meldt geen tussenstappen: de stap volgt de (geschatte) voortgang
      const stappen = (f: number) => onProgress?.(f, f < 0.35 ? t('Pagina ophalen…') : f < 0.75 ? t('Chefke leest het recept…') : t('Ingrediënten en foto erbij zoeken…'));
      const { recipe, quota } = await invokeAi('recipe-from-url', { url }, '', stappen);
      draft = aiRecipeToDraft(recipe);
      const left = quota?.url_remaining != null ? ' ' + plural(quota.url_remaining, 'Je huishouden kan vandaag nog {n} link laten lezen.', 'Je huishouden kan vandaag nog {n} links laten lezen.') : '';
      notice = t('Ingelezen door Chefke. Controleer alles even voor je opslaat.') + left;
    } catch (e) {
      // Limiet bereikt: stoppen (niet de gegevens van de site zonder Chefke overnemen); met de hand kan wel
      if (e instanceof AiImportError && e.code === 'limit') throw new AiImportError(`${e.message} ${t('Je kunt het recept wel zelf invoeren.')}`, 'limit');
      throw e;
    }
    const known = await listIngredients().catch(() => []);
    draft.ingredients = matchExisting(draft.ingredients, known).map((i, n) => ({ ...i, existing: i.existing || draft.ingredients[n].existing }));
    return { ...draft, source: draft.source ?? url, notice };
  },
};
