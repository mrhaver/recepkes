// Supabase Edge Function: boodschappen uit lange tekst (bv. een geplakt lijstje of appje) of een foto
// (briefje, folder, recept) halen met de AI. Vanaf Hulpkok (limiet plans.daily_ai_shopping, soort 'shopping').
// De app toont de gevonden artikelen; de gebruiker kiest zelf wat op de lijst komt.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { taalVan, vertaalAntwoord } from '../_shared/taal.ts';
import { laadCatalogus } from '../_shared/catalogus.ts';
import { schoonAiBoodschappen } from '../_shared/boodschappen.ts';

const MODEL = 'claude-haiku-5-5';
const MAX_TEXT = 8000;
const MAX_IMAGES = 2;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const nullable = (type: string) => ({ anyOf: [{ type }, { type: 'null' }] });

const SYSTEM = `Je haalt boodschappen uit tekst of foto's (boodschappenbriefje, appje, recept, folder, foto van een lege koelkast of voorraadkast).
Regels:
- Eén regel per artikel. name: korte Nederlandse productnaam met hoofdletter, zonder hoeveelheid ("Melk", "Kipfilet").
- quantity: getal als het er staat of duidelijk is (½ = 0.5), anders null. unit: kies uit de toegestane eenheden, lege string als er geen is.
- category: de supermarktafdeling.
- existing_ingredient: staat precies hetzelfde product in de lijst met bestaande ingrediënten (ook meervoud of andere schrijfwijze), geef dan exact die naam. Anders null.
- Staat er een recept, geef dan de ingrediënten als boodschappen (geen bereidingsstappen). Zout, peper en water alleen als ze er expliciet staan.
- Voeg hetzelfde product samen. Negeer alles wat geen boodschap is (groeten, prijzen, reclame).
- Geen boodschappen gevonden: lege lijst.`;

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Alleen POST' }, 405);
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ error: 'ANTHROPIC_API_KEY ontbreekt in de Edge Function secrets.' }, 500);
  const supaUrl = Deno.env.get('SUPABASE_URL')!;

  const authHeader = req.headers.get('Authorization') ?? '';
  const userDb = createClient(supaUrl, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userDb.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  if (!user) return json({ error: 'Niet ingelogd' }, 401);
  const { data: member } = await userDb.from('household_members').select('household_id').eq('user_id', user.id).maybeSingle();
  if (!member) return json({ error: 'Je hoort nog niet bij een huishouden' }, 403);

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : '';
  const images = (Array.isArray(body?.images) ? body.images : []).slice(0, MAX_IMAGES)
    .filter((i: { media_type?: unknown; data?: unknown }) => ALLOWED.includes(String(i?.media_type)) && typeof i?.data === 'string');
  if (!text && !images.length) return json({ error: 'Plak een lijstje of kies een foto.' }, 400);

  const admin = createClient(supaUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: usageId, error: quotaError } = await admin.rpc('reserve_ai', { p_household: member.household_id, p_user: user.id, p_kind: 'shopping' });
  if (quotaError) {
    const limit = /DAGLIMIET|GEENTOEGANG/.test(quotaError.message);
    return json({ error: quotaError.message.replace(/^.*(DAGLIMIET|GEENTOEGANG):\s*/, ''), code: limit ? 'limit' : 'quota_error' }, limit ? 429 : 500);
  }
  const cancel = () => admin.from('ai_usage').delete().eq('id', usageId);

  try {
    const [catalogus, { data: ingredients }] = await Promise.all([
      laadCatalogus(admin, member.household_id),
      userDb.from('ingredients').select('id,name,category').order('name'),
    ]);
    const known = (ingredients ?? []) as { id: string; name: string; category: string }[];
    const schema = {
      type: 'object',
      additionalProperties: false,
      required: ['items'],
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'quantity', 'unit', 'category', 'existing_ingredient'],
            properties: {
              name: { type: 'string' },
              quantity: nullable('number'),
              unit: { type: 'string', enum: catalogus.units },
              category: { type: 'string', enum: catalogus.categories },
              existing_ingredient: nullable('string'),
            },
          },
        },
      },
    };
    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      messages: [{
        role: 'user',
        content: [
          ...images.map((i: { media_type: string; data: string }) => ({
            type: 'image' as const,
            source: { type: 'base64' as const, media_type: i.media_type as 'image/jpeg', data: i.data },
          })),
          {
            type: 'text' as const,
            text: `Bestaande ingrediënten: ${known.map((k) => k.name).join(', ') || '(nog geen)'}\n\n` +
              (text ? `<tekst>\n${text}\n</tekst>` : 'Haal de boodschappen uit de foto.'),
          },
        ],
      }],
    });
    if (message.stop_reason === 'refusal') throw new Error('refusal');
    const block = message.content.find((b) => b.type === 'text');
    const parsed = block && block.type === 'text' ? JSON.parse(block.text) : { items: [] };
    const items = schoonAiBoodschappen(parsed.items, catalogus.units, catalogus.categories, known);
    if (!items.length) {
      await cancel();
      return json({ error: 'Ik vond er geen boodschappen in.', code: 'empty' }, 422);
    }
    await admin.from('ai_usage').update({ model: MODEL, input_tokens: message.usage.input_tokens, output_tokens: message.usage.output_tokens }).eq('id', usageId);
    const { data: quota } = await userDb.rpc('ai_quota');
    return json({ items, quota });
  } catch (e) {
    console.error(e);
    await cancel();
    return json({ error: 'Er ging iets mis bij het lezen. Probeer het nog eens.', code: 'ai_error' }, 502);
  }
}

Deno.serve(async (req) => {
  const lang = await taalVan(req); // vóór handle(), die de body leest
  return vertaalAntwoord(await handle(req), lang);
});
