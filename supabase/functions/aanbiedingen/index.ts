// Supabase Edge Function: aanbiedingen (bron: PrijsProfeet, gratis laag) voor wat op de lijst staat en
// wat het huishouden vaak koopt, volgens de instellingen van het huishouden. Bronvermelding in de app is verplicht.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { taalVan, vertaalAntwoord } from '../_shared/taal.ts';
import { haalAanbiedingen, leesInstellingen, zoekTermen } from '../_shared/aanbiedingen-ophalen.ts';
import { laadCatalogus } from '../_shared/catalogus.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Alleen POST' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  const userDb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userDb.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  if (!user) return json({ error: 'Niet ingelogd' }, 401);
  const { data: member } = await userDb.from('household_members').select('household_id').eq('user_id', user.id).maybeSingle();
  if (!member) return json({ error: 'Je hoort nog niet bij een huishouden' }, 403);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const inst = await leesInstellingen(userDb, member.household_id);
  if (!inst.aan) return json({ items: [], uit: true });
  const catalogus = await laadCatalogus(admin);
  const termen = await zoekTermen(userDb, member.household_id, catalogus.categories);
  const { items, mislukt } = await haalAanbiedingen(admin, termen, inst.winkels);
  if (!items.length && mislukt) return json({ error: 'De aanbiedingen zijn nu niet te laden.' }, 502);
  return json({ items });
}

Deno.serve(async (req) => {
  const lang = await taalVan(req);
  return vertaalAntwoord(await handle(req), lang);
});
