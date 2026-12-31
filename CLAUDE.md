# Recepkes (repo mrhaver/recepkes)

Mobiele PWA voor recepten, weekmenu en boodschappen per huishouden, met AI-hulp "Chefke".
Antwoord de gebruiker in het **Nederlands**.

## Uitrollen
- Push naar `main` = uitrollen: eerst **beta** (https://beta-app.recepkes.nl, Supabase-project `recepkes-beta`),
  daarna **productie** (https://app.recepkes.nl, Supabase `pmgumfcxelormzlackpa`). Zie `.github/workflows/deploy.yml`.
- **Afspraak met de eigenaar:** wijzigingen mogen zonder extra goedkeuring naar `main` (dus beta én productie),
  **tenzij** de eigenaar zegt dat het alleen naar beta moet. Push dan naar de branch `beta`
  (`git push -f origin HEAD:beta`): die rolt alleen naar beta uit. Pas na akkoord dezelfde commit naar `main`.
- Push met `git -c push.negotiate=true push origin main`, auteur `mrhaver <mrhaver@users.noreply.github.com>`.
- Volg de run met `gh run watch` / `gh run view --log` en meld het resultaat.
- **Release notes:** na elke productie-uitrol zet de workflow een tag `vJJJJ.MM.DD.N` en schrijft de commit-titels
  sinds de vorige tag naar de wiki-pagina *Release-notes*. Schrijf commit-titels daarom als korte, begrijpelijke
  Nederlandse zin over wat er voor de gebruiker verandert (bv. "Chefke: recept van foto of link").
- **Wiki:** vaste pagina's (zoals Home) staan in `wiki/` in de repo; de workflow zet ze bij elke productie-uitrol
  in de wiki. Nieuwe functie? Werk dan ook `wiki/Home.md` bij.
- De eerste gebruiker in beta wordt automatisch beheerder; huishoudens van beheerders krijgen daar Chef-kok.

## Stack
- Vite + React + TypeScript, HashRouter, vite-plugin-pwa, lucide-react. `VITE_BASE=./` (relatieve paden).
- Supabase: Postgres met RLS, RPC's (`admin_*`, `reserve_ai`, `ai_quota`, `report_chat`), Edge Functions (Deno)
  `chef-chat`, `recipe-from-photo`, `recipe-from-url` met `npm:@anthropic-ai/sdk`, en `boodschap`
  (boodschappen via een koppelcode, voor Siri/iPhone-opdrachten; tabel `link_tokens`, alleen de hash wordt bewaard).
  **Recept delen vanuit andere apps:** iPhone via een opdracht in het deelmenu: POST `{code, url}` naar `recipe-from-url`
  (met koppelcode = meteen bewaren via RPC's `link_resolve` en `link_save_recipe`, antwoord platte tekst). Android via
  `share_target` in het manifest: de app opent met `?url=…` → `src/lib/gedeeld.ts` → Nieuw recept van link (`auto=1`).
  Chefke zoekt foto's bij Pexels (tool `propose_recipe_image`); sleutel `PEXELS_API_KEY` staat in GitHub-secrets en wordt
  door `supabase/plaatjes-sleutels.sh` in Supabase gezet (beta en productie). Bij een link-import (`recipe-from-url`) neemt
  hij de foto van de site (schema.org/Open Graph), anders Pexels (Hulpkok en Chef-kok). Instagram-fotolinks verlopen: die niet.
  Opgeheven functies haalt `supabase/functies-opruimen.sh` bij de uitrol weg uit Supabase.
- Abonnementen (tabel `plans`): `afwasser` (gratis: tot 10 recepten, 1 AI-import per dag, 20 chatberichten per dag, geen meldingen/kaarten/Siri),
  `hulpkok` (€1,50 p/m: tot 100 recepten, 3 AI-imports per dag, 50 chatberichten per dag, meldingen, tot 10 kaarten, Siri), `chef` (Chef-kok, €3 p/m:
  alles onbeperkt, 10 AI-imports per dag). AI-imports = foto + link samen (`plans.daily_ai_imports`); meldingen
  (`plans.meldingen`, in `push_targets`) en kaarten (`plans.max_cards`, trigger `cards_limit`) per abonnement.
  Meer recepten dan het abonnement toestaat: de oudste blijven open, de rest **op slot** (`recipe_op_slot`, in de app als
  `op_slot`; aanpassen kan dan niet, verwijderen wel). Teksten "wat zit erin" komen uit `src/lib/abonnementen.ts`.
  30% van elk abonnement gaat naar de Voedselbank en Stichting Armoedefonds (staat bij Abonnement en in de rondleiding).
- **Rondleiding** (`src/components/Rondleiding.tsx`): eerste keer op de startpagina (`user_metadata.rondleiding_gezien`),
  opnieuw via Meer. Taal kiezen bij account aanmaken (`src/pages/Login.tsx`).
- **Betalen (Stripe):** Edge Functions `stripe` (status/checkout/portal) en `stripe-webhook` (zet `households.plan`,
  `plan_until`, `stripe_*`). Staat pas aan als GitHub-secret `STRIPE_SECRET_KEY` (productie, live) of
  `STRIPE_SECRET_KEY_BETA` (beta, testmodus) bestaat: `supabase/stripe-instellen.sh` zet die in Supabase en maakt de
  webhook in Stripe aan (`STRIPE_WEBHOOK_SECRET`). Prijzen (lookup_key `recepkes_<plan>_maand`, bedrag uit
  `plans.price_cents`) en het klantportaal maakt de functie zelf aan. Gedeelde code en tests: `_shared/stripe.ts`.
- **Boodschappen uit tekst of foto:** Edge Function `shopping-from-input` (AI), limiet `plans.daily_ai_shopping`
  (Afwasser 1, Hulpkok 20 per dag, Chef-kok onbeperkt).
- **Afdeling raden / "Bedoel je…?":** `src/lib/suggest.ts` (koppelen aan ingrediënten, typfouten) en
  `_shared/categorie.ts` (woordenlijst per afdeling, ook gebruikt door `boodschap` voor Siri). Woorden toevoegen? Daar.
  Foto's zoeken bij recepten: alleen als `plans.daily_ai_images` niet 0 is (Hulpkok en Chef-kok).
- **Pushmeldingen (Web Push):** triggers zetten gebeurtenissen in `push_queue`; pg_cron roept elke minuut (en dagelijks
  14:00 UTC) via pg_net de Edge Function `meldingen` aan, die bundelt (90 s) en verstuurt. Versleuteling/VAPID zonder
  bibliotheek in `_shared/webpush.ts`, teksten per taal in `_shared/meldingteksten.ts` (taal per toestel).
  Toestellen in `push_subscriptions` (met `session_id`: uitgelogd of sessie verlopen = niets meer), voorkeuren in `push_prefs`.
  Seintje `herinnering`: vast na 5 dagen weg, tekst naar wat iemand het meest gebruikte (`push_claim_reminders`).
  App: `src/lib/push.ts`, `src/components/Meldingen.tsx`, service worker `public/push-sw.js`. VAPID-sleutels maakt
  `supabase/meldingen-instellen.sh` één keer aan in Supabase (nooit vervangen).
- **Beheerders van een huishouden:** `household_members.role` (`beheerder`/`lid`); de eerste in een huishouden is beheerder
  (trigger). RPC's `household_set_role` en `household_remove_member`; de laatste beheerder kan niet weg of terug naar lid,
  valt hij toch weg (account verwijderd) dan wordt het langst zittende lid beheerder. Leden mogen alleen `display_name` wijzigen.
  App: `src/components/Leden.tsx`. (Los hiervan: `app_admins` = beheerders van de hele app.)
- **Eén huishouden per gebruiker:** overstappen via `household_switch_info`/`switch_household` (scherm `src/pages/JoinInvite.tsx`,
  route `#/meedoen/<code>`); de gedeelde vertrek-logica staat in `household_leave` (laatste beheerder wijst opvolger aan,
  alleen over = huishouden weg, niet bij lopend abonnement). Welkomstscherm zonder huishouden: `src/pages/HouseholdSetup.tsx`
  (naam bij code via `invite_info`, aansluiten via `household_join`).
- **Toegang:** `households.toegang` = `open` of `goedkeuren`. Bij `goedkeuren` worden aansluiten en overstappen een rij in
  `household_join_requests`; elke beheerder beslist met `household_decide_request` (pushsoort `aanvraag`, alleen beheerders).
- **Berichten bij openen:** `household_notices` (eruit gehaald, huishouden verwijderd, toegelaten, geweigerd); de app haalt
  ze één keer op met `take_household_notices` (`src/components/HuishoudenBericht.tsx`). App-beheer kan een huishouden
  verwijderen met `admin_delete_household` (pagina Beheer).
- **Beheer** (`src/pages/Admin.tsx`, route `#/beheer/<deel>`): menu met losse onderdelen (gebruik, huishoudens, chat-meldingen,
  lessen, afdelingen en eenheden). Huishoudens via `admin_households_zoek` (zoeken, filter op abonnement, 25 per keer),
  onderdelen in `src/pages/beheer/`. Detail per huishouden: route `#/beheer/huishoudens/<id>`, RPC `admin_household_detail`.
  "Laatst actief" = `household_laatst_actief` (paginabezoek, Chefke of iets in `household_stats`).
- **Weekmenu-momenten:** `meal_plan.moment` (ontbijt, tussendoor, lunch, diner, snack, toetje; standaard diner), labels in
  `src/lib/momenten.ts`. De dagelijkse melding "vandaag" (`push_today`) kijkt alleen naar het diner van vanavond.
- **Beoordelingen:** cijfer 1-10 per persoon in `recipe_ratings`, op het oorspronkelijke recept (`recipe_root` =
  `origin_recipe_id` of het eigen id; `import_shared_recipe` zet de herkomst). RPC's `recipe_rating` (eigen huishouden) en
  `shared_recipe_rating` (deellink) geven mijn cijfer + gemiddelde huishouden + iedereen; lijst via computed field `cijfer:recipe_cijfer`.
  App: `src/components/Beoordeling.tsx`.
- **Statistieken per huishouden:** tabel `household_stats` (leden lezen hun eigen huishouden). Triggers op boodschappen
  (toegevoegd/gekocht), weekmenu en beoordelingen; vanuit de app `statLog()` → RPC `stat_log` (kaart getoond, recept bekeken,
  recept naar boodschappen). RPC `household_stats_overzicht` bestaat nog, maar wordt in de app niet getoond. Ideeën: `wiki/Statistieken-ideeen.md`.
- **Gebruiksstatistieken:** `src/lib/analytics.ts` (`paginaBezocht` in de Shell, `gebruik('…')` bij functies) stuurt
  pakketjes naar RPC `log_events` (tabel `analytics_events`, alleen ingelogd, geen inhoud, na 365 dagen weg via pg_cron).
  Beheer ziet de totalen via `admin_analytics` (unieke gebruikers per dag, pagina's, functies). Nieuwe functie? Zet er een `gebruik()` bij.

- **Kaarten** (klantenkaarten en cadeaukaarten): tabel `cards`; gedeeld = `household_id` gezet, alleen voor jezelf =
  `household_id` leeg (alleen `owner_id` ziet hem). Delen aanpassen mag alleen de eigenaar (trigger `cards_guard`).
  Bekende kaarten (naam + kleur, geen logo's) en hulpfuncties (EAN-controle, soort code, saldo) in `src/lib/kaarten.ts`;
  pagina's `src/pages/Kaarten.tsx`, `KaartDetail.tsx`, `KaartForm.tsx`; code tekenen `src/components/Streepjescode.tsx`
  (jsbarcode/qrcode), scannen `src/components/Scanner.tsx` (BarcodeDetector, anders @zxing/browser). Bibliotheken pas laden
  als ze nodig zijn (dynamische import).

- **Uitgaven:** `pages/Uitgaven.tsx` (route `/uitgaven`, ook als menu-item). Edge Function `bonnetjes` leest een bon (foto's/PDF,
  niet bewaard; AI-soort `receipt`, 10 per dag in elk abonnement) en geeft bespaartips; bedragen rekent `_shared/uitgaven.ts` zelf uit.
  Tabel `receipts`. Zondag en laatste dag van de maand: melding `uitgaven` (Edge Function `meldingen`, dagelijks).
- **Aankondigingen (afspraak met de eigenaar):** bij een grote nieuwe functie (nieuwe pagina of mogelijkheid) mag je zonder
  te vragen een melding sturen: zet bovenaan `_shared/nieuws.ts` een regel (nieuwe `id`, datum van uitrol) en een kaart met
  korte visuele uitleg bovenaan `pages/Nieuw.tsx` (`#/nieuw`). Kleine wijzigingen en reparaties: geen melding. Verstuurd
  met de dagelijkse ronde (14:00 UTC), één keer (`news_sent`), uit te zetten (meldingsoort `nieuw`).
- **Afdelingen per huishouden:** `household_categories` (Meer → Afdelingen, `pages/Afdelingen.tsx`): van Recepkes of eigen
  lijst. Producten houden hun categorie; tonen via `useCatalog().toon` / `_shared/afdelingen.ts`, raden met `standaard`.
- **Recepkes Wrapped:** `pages/Wrapped.tsx` + RPC `wrapped(jaar)`, alleen 25–31 december.
- **Chefke, link van klembord:** plak-icoon in de chatbalk (`leesKlembord` in `Chef.tsx`); mag de browser zelf kijken
  (niet op iPhone), dan alleen een knop als er een link op het klembord staat. voortgangsbalk bij inlezen is een
  schatting (`invokeAi`), de server meldt geen tussenstappen.

- **Chefke, "Wat kan ik maken?":** tool `find_by_ingredients` in `chef-chat`; vergelijken gebeurt zonder AI in
  `_shared/watkanik.ts` (test `src/lib/watkanik.test.ts`). Foto's gaan mee met het chatbericht (hooguit 2, telt als 1 bericht,
  niet bewaard).

- **Recept uit PDF:** `recipe-from-photo` krijgt `pdf` (base64, hooguit 8 MB). Eerst `countTokens` (te openen, hooguit
  ongeveer 30 bladzijden), dan leest Chefke; zonder recept (`is_recipe`) telt het niet mee. Bij meer recepten alleen het
  eerste, de rest noemt hij. Niets wordt bewaard. Word-bestanden kunnen niet.

- **Aanbiedingen:** Edge Function `aanbiedingen` (bron PrijsProfeet, gratis laag, geen key) voor producten op de lijst en wat
  vaak gekocht wordt (`household_stats`); instellingen per huishouden in `offer_settings` (Meer → Aanbiedingen: aan/uit, winkels); ophalen in
  `_shared/aanbiedingen-ophalen.ts`; Chefke heeft de tool `zoek_aanbiedingen` als het aan staat; koppelen in `_shared/aanbiedingen.ts` (test `src/lib/aanbiedingen.test.ts`), getoond
  op Boodschappen. Voorwaarden: **PrijsProfeet met link vermelden op elk scherm met hun data** (ook gratis commercieel),
  cache hooguit 24 uur (`aanbieding_cache`, 12 uur), niet doorverkopen. Alleen productnamen gaan naar buiten.
- **Boodschap aanpassen:** potlood/aantal op de regel → `src/components/BoodschapBewerk.tsx`.

## Regels
- **Paginatitels zonder icoon** (afspraak met de eigenaar): een `<h1>` is alleen tekst, ook op nieuwe pagina's. Iconen in het
  menu, knoppen en kaartkopjes mogen wel.
- **Vertalingen:** Nederlandse tekst is de sleutel (`t('...')`, `plural(...)`). Elke sleutel moet in
  `src/i18n/brabants.ts` én `src/i18n/zeeuws.ts` (Zeeuws-Vlaams) staan (Brabants is de standaardtaal);
  `src/i18n/i18n.test.ts` controleert dat. Chefke en de Edge Functions kennen ook `zeeuws` (`_shared/taal.ts`).
- **Migraties:** nieuw bestand in `supabase/migrations/` plus een rollback met dezelfde naam in
  `supabase/rollbacks/`. Bestaande migraties nooit aanpassen.
- **Geheimen:** nooit secret keys, API-keys of wachtwoorden in de repo of in de chat. De publishable key mag
  in `.env.production`. De Anthropic-key van productie staat alleen in Supabase; beta krijgt
  `ANTHROPIC_API_KEY_BETA` via GitHub-secrets. Geen e-mailadressen van gebruikers in de (openbare) repo.
- **Mail:** afzender `noreply@recepkes.nl` via Mailgun (EU), domein `recepkes.nl` (SPF/DKIM/DMARC in DNS).
  SMTP-gegevens staan in GitHub-secrets `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (zelfde voor beta en productie).
  `supabase/mail/instellen.sh` zet bij elke uitrol de afzender en de templates uit `supabase/mail/templates.mjs` in Supabase.
  Mails in de taal van de gebruiker via `user_metadata.lang` (Go-template, anders Nederlands); de app slaat die taal op.
- **Plaatjes:** voorlopig **geen plaatjes opslaan in Supabase** (geen Storage, geen AI-plaatjes): bij recepten alleen
  links naar foto's buiten ons platform (site van het recept, Pexels). Zelf foto's van willekeurige websites kopiëren:
  nee (auteursrecht). De lege bucket `recept-plaatjes` uit een eerdere migratie wordt niet gebruikt.
- **Feestthema's:** `src/lib/thema.ts` (`THEMAS`: periode, achtergrond en figuurtjes; knoppen en menu kleuren nooit mee, wens van de eigenaar; bij overlap wint de
  bovenste; verschuivende dagen worden berekend). Gekozen op datum bij openen en bij terugkomen in de app.
  Vooruitkijken: `?thema=<naam>` (of `uit`) in het adres. Nieuw thema? Daar toevoegen, met test in `thema.test.ts`.
  4 mei bewust geen thema. Seizoenen (onder de feestdagen, die gaan altijd voor) met eigen tekeningen en figuurtjes in `src/lib/decor.ts`; oud en nieuw de wintersneeuw met vuurwerk.
  Kerst: mutsje op de laatste letter van `.page h1` (styles.css) en af en toe de slee (`slee.ts`, ongeveer elke minuut, slingerend, achter de kaartjes).
- Beta-uiterlijk via `VITE_OMGEVING=beta` (label, naam, kleur) en `beta-icons/` (iconen met BETA-label).

## Controleren voor je pusht
- `npx tsc -b` en `npm test`.
- UI-wijzigingen: bouw met nep-Supabase (`VITE_SUPABASE_URL=https://demo.supabase.co VITE_SUPABASE_ANON_KEY=x`)
  en bekijk het met Playwright op een iPhone-viewport, met gemockte Supabase-routes.
