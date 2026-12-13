// Supabase Edge Function: boodschappen toevoegen met een koppelcode (bv. vanuit een iPhone-opdracht / Siri).
// POST { "code": "rk_…", "text": "twee kilo patatten en melk" }  (code mag ook als Authorization: Bearer rk_…)
// Antwoord is altijd platte tekst die Siri kan voorlezen.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { kiesTaal, type Lang } from '../_shared/taal.ts';
import { MAX_TEKST, parseBoodschappen } from '../_shared/boodschappen.ts';
import { raadCategorie } from '../_shared/categorie.ts';
import { laadCatalogus } from '../_shared/catalogus.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const TEKST: Record<string, Record<Lang, string>> = {
  ok: { nl: 'Op de boodschappenlijst gezet: {items}.', brabants: 'Komt in orde! Op de boodschappenlijst: {items}.', zeeuws: '’t Is in orde! Op de commissielijst: {items}.' },
  leeg: { nl: 'Ik hoorde niets om op de lijst te zetten.', brabants: 'Ik hoorde niks om op de lijst te zetten.', zeeuws: '’k ’oorde niks om op de lijst te zetten.' },
  ongeldig: {
    nl: 'Deze koppelcode werkt niet (meer). Maak een nieuwe in Recepkes onder Meer, Koppelingen.',
    brabants: 'Deze koppelcode werkt nie (meer). Maak een nieuwe in Recepkes onder Meer, Koppelingen.',
    zeeuws: 'Deze koppelcode doe ’t nie (meer). Maak e nieuwe in Recepkes onder Meer, Koppelingen.',
  },
  limiet: {
    nl: 'Je hebt vandaag al heel vaak iets toegevoegd. Morgen kan het weer.',
    brabants: 'Ge hebt vandaag al heel vaak iets toegevoegd. Morgen kan het weer.',
    zeeuws: 'Ge ’ei vandaege al dikkels iets toegevoegd. Morgen kan ’t weer.',
  },
  fout: {
    nl: 'Er ging iets mis bij Recepkes. Probeer het nog eens.',
    brabants: 'Er ging iets mis bij Recepkes. Probeer het nog ’s.',
    zeeuws: 'Er gieng iets mis bie Recepkes. Probeer ’t nog ’s.',
  },
  abonnement: {
    nl: 'Siri zit niet in jullie abonnement. Met Hulpkok, voor anderhalve euro per maand, kan het wel.',
    brabants: 'Siri zit nie in oew abonnement. Mee Hulpkok, voor anderhalve euro per maand, kan het wel.',
    zeeuws: 'Siri zit nie in julder abonnement. Mee Hulpkok, voor anderhalve euro per maand, kan ’t wel.',
  },
  methode: { nl: 'Gebruik POST.', brabants: 'Gebruik POST.', zeeuws: 'Gebruuk POST.' },
};

const antwoord = (soort: keyof typeof TEKST, lang: Lang, status = 200, items = '') =>
  new Response(TEKST[soort][lang].replace('{items}', items), {
    status,
    headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' },
  });

/** "melk", "2 kg patatten", "6 eieren" → "melk, 2 kg patatten en 6 eieren" */
export function opsomming(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} en ${items[items.length - 1]}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  let body: Record<string, unknown> = {};
  const type = req.headers.get('Content-Type') ?? '';
  if (req.method === 'POST') {
    const raw = (await req.text().catch(() => '')).slice(0, 4000);
    if (type.includes('json') || raw.trim().startsWith('{')) {
      try { body = JSON.parse(raw) ?? {}; } catch { body = {}; }
    } else if (type.includes('form')) {
      body = Object.fromEntries(new URLSearchParams(raw));
    } else {
      body = { text: raw };
    }
  }
  let lang = kiesTaal(body.lang);
  if (req.method !== 'POST') return antwoord('methode', lang, 405);

  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const code = String(body.code ?? (bearer.startsWith('rk_') ? bearer : '')).trim();
  if (!/^rk_[0-9a-f]{48}$/.test(code)) return antwoord('ongeldig', lang, 401);

  const items = parseBoodschappen(String(body.text ?? body.tekst ?? '').slice(0, MAX_TEKST));

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  // Ook zonder items de code controleren, zodat een foute code altijd een duidelijke melding geeft.
  // Afdeling raden voor producten die het huishouden nog niet kent (de database gebruikt die alleen dan)
  const { categories } = await laadCatalogus(supabase);
  const withCategory = items.map((i) => ({ ...i, category: raadCategorie(i.name, categories) }));
  const { data, error } = await supabase.rpc('link_add_shopping', { p_token: code, p_items: withCategory });
  if (error) {
    console.error('link_add_shopping', error.message);
    return antwoord('fout', lang, 500);
  }
  if (!body.lang && data?.lang) lang = kiesTaal(data.lang);
  if (data?.error === 'ongeldig') return antwoord('ongeldig', lang, 401);
  if (data?.error === 'limiet') return antwoord('limiet', lang, 429);
  if (data?.error === 'abonnement') return antwoord('abonnement', lang, 403);
  const added: string[] = Array.isArray(data?.added) ? data.added : [];
  if (!added.length) return antwoord('leeg', lang);
  return antwoord('ok', lang, 200, opsomming(added));
});
