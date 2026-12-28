// Meldingen van de Edge Functions in de taal van de app.
// De functies schrijven gewoon Nederlands; vertaalAntwoord() zet de foutmelding
// om naar Brabants als de app daarom vraagt (body.lang, standaard Brabants).
// De receptinhoud van de AI blijft altijd in standaard Nederlands.

export type Lang = 'brabants' | 'zeeuws' | 'nl';

export function kiesTaal(value: unknown): Lang {
  return value === 'nl' || value === 'zeeuws' ? value : 'brabants';
}

const VAST: Record<string, string> = {
  'Niet ingelogd': 'Ge zijt nie ingelogd',
  'Je hoort nog niet bij een huishouden': 'Ge hoort nog nie bij een huishouden',
  'Ongeldige aanvraag': 'Daar klopt iets nie aan dit verzoek',
  "Geen foto's ontvangen": "Er zijn gin foto's binnengekomen",
  'Ongeldig fotoformaat': 'Dit soort foto kunnen we nie lezen',
  'Chefke kon deze foto niet lezen.': 'Chefke kon mee deze foto niks beginnen.',
  'Chefke kon deze pagina niet lezen.': 'Chefke kon mee deze pagina niks beginnen.',
  'Chefke gaf geen antwoord.': 'Chefke gaf gin antwoord.',
  'Het recept was te lang om in één keer te lezen.': 'Het recepke was te lang om in één keer te lezen.',
  'Er is geen recept op de foto gevonden.': 'Er staat gin recepke op deze foto.',
  'De aanbiedingen zijn nu niet te laden.': "De aanbiedingen kunnen we nou nie laden.",
  "Deze PDF is te groot (hooguit 8 MB).": "Deze PDF is veuls te groot (hooguit 8 MB).",
  "Dit bestand is geen PDF.": "Dit bestand is gin PDF.",
  "Deze PDF kan niet worden geopend. Staat er een wachtwoord op?": "Deze PDF krijg ik nie open. Zit er soms een wachtwoord op?",
  "Deze PDF heeft te veel bladzijden. Bewaar alleen de bladzijden van het recept.": "Deze PDF hee veuls te veul bladzijden. Bewaar alleen de bladzijden van het recepke.",
  "Chefke kon dit document niet lezen.": "Chefke kon mee dit document niks beginnen.",
  "Importeren lukt niet: in dit document staat niets wat op een recept lijkt.": "Importeren lukt nie: in dit document staot niks wa op een recepke lijkt.",
  'Vul een link in.': 'Vul efkes een link in.',
  'Deze link is te lang.': 'Deze link is veuls te lang.',
  'Dit is geen geldige link. Kopieer de link van de pagina en plak hem hier.':
    'Dit is gin goei link. Kopieer de link van de pagina en plak ’m hier.',
  'Alleen links die met http:// of https:// beginnen worden ondersteund.':
    'Alleen links die mee http:// of https:// beginnen werken.',
  'Links met een gebruikersnaam of wachtwoord worden niet ondersteund.':
    'Links mee een gebruikersnaam of wachtwoord werken nie.',
  'Deze link gebruikt een ongebruikelijke poort.': 'Deze link gebruikt een rare poort.',
  'Gebruik een gewone websitelink in plaats van een IP-adres.': 'Gebruik efkes een gewone websitelink in plaats van een IP-adres.',
  'Deze link kan niet worden opgehaald.': 'Deze link kunnen we nie ophalen.',
  'De website reageert niet (te traag). Probeer het later nog eens.':
    'De website reageert nie (te traag). Probeer het straks nog ’s.',
  'De website kon niet worden bereikt. Klopt de link?': 'We kunnen de website nie bereiken. Klopt de link wel?',
  'Deze pagina bestaat niet (meer). Klopt de link?': 'Deze pagina bestaat nie (meer). Klopt de link wel?',
  'Deze website blokkeert automatisch ophalen. Maak een screenshot van het recept en gebruik "Van foto".':
    'Deze website houdt ons buiten de deur. Maak een screenshot van het recepke en gebruik "Van foto".',
  'Dit is een PDF, geen webpagina. Maak een screenshot en gebruik "Van foto".':
    'Dit is een PDF, gin webpagina. Maak een screenshot en gebruik "Van foto".',
  'Deze link wijst niet naar een webpagina.': 'Deze link wijst nie naar een webpagina.',
  'Deze link stuurt te vaak door.': 'Deze link stuurt oe te vaak door.',
  'Dit is geen link naar een Instagram-bericht. Open het bericht, tik op ··· en kies "Link kopiëren".':
    'Dit is gin link naar een Instagram-bericht. Open het bericht, tik op ··· en kies "Link kopiëren".',
  'Uit dit Instagram-bericht kon Chefke geen recept halen. Het recept moet in het onderschrift (de caption) staan om het te kunnen importeren.':
    'Uit dit Instagram-bericht kon Chefke gin recepke halen. Het recepke moet in het onderschrift (de caption) staan om het te kunnen importeren.',
  'Op deze pagina staat (bijna) geen tekst. Misschien moet je inloggen of laadt de site het recept pas later. Probeer een screenshot met "Van foto".':
    'Op deze pagina staat (bekan) gin tekst. Misschien moet ge inloggen of laadt de site het recepke pas later. Probeer een screenshot mee "Van foto".',
  'Op deze pagina is geen recept gevonden. Klopt de link?': 'Op deze pagina staat gin recepke. Klopt de link wel?',
  'Er ging iets mis bij het lezen van de link. Probeer het nog eens.':
    'Er ging iets mis bij het lezen van de link. Probeer het nog ’s.',
  'Chefke gaf een fout.': 'Chefke deed efkes moeilijk.',
  'Daar kan ik je niet mee helpen.': 'Daar kan ik oe nie mee helpen.',
  'Ik kreeg er even geen goed antwoord op. Probeer het anders te vragen.': 'Ik kreeg er efkes gin goed antwoord op. Vraag het eens op een andere manier.',
  'Er ging iets mis bij de chat. Probeer het nog eens.': 'Er ging iets mis bij het kletsen. Probeer het nog ’s.',
  'Betalen is nog niet ingesteld.': 'Betalen is nog nie ingesteld.',
  'Je hebt nog geen betaald abonnement.': 'Ge hebt nog gin betaald abonnement.',
  'Onbekend abonnement.': 'Da abonnement kennen we nie.',
  'Stripe gaf een fout. Probeer het later nog eens.': 'Stripe deed moeilijk. Probeer het straks nog ’s.',
  'Plak een lijstje of kies een foto.': 'Plak unne lijst of kies unne foto.',
  'Ik vond er geen boodschappen in.': 'Ik vond er gin boodschappen in.',
  'Kies een foto of PDF van de bon.': 'Kies unne foto of PDF van de bon.',
  'Ik zie hier geen kassabon in. Probeer een scherpere foto.': 'Ik zie hier gin kassabon in. Probeer unne scherpere foto.',
  'Deze PDF is te lang voor een kassabon.': 'Deze PDF is te lang vur unne kassabon.',
  'Scan eerst minstens 3 bonnen, dan kan ik zinnige tips geven.': 'Scan irst minstens 3 bonnen, dan kan ik zinnige tips geven.',
  'Er ging iets mis bij het lezen. Probeer het nog eens.': 'Er ging iets mis bij ’t lezen. Probeer het nog ’s.',
  'Meldingen zijn nog niet ingesteld.': 'Meldingen staan nog nie aan.',
};

// Zeeuws-Vlaams: de meest voorkomende meldingen; de rest blijft gewoon Nederlands.
const ZEEUWS: Record<string, string> = {
  'Niet ingelogd': 'Ge zie nie ingelogd',
  'Je hoort nog niet bij een huishouden': 'Ge ’oort nog nie bie e ’uus’ouden',
  'Ongeldige aanvraag': 'Daor klopt iets nie aan dit verzoek',
  'Vul een link in.': 'Vul effen e link in.',
  'Er is geen recept op de foto gevonden.': 'Er staot gin recept op deze foto.',
  'De aanbiedingen zijn nu niet te laden.': "De anbiedingen kunne we noe nie laeje.",
  "Deze PDF is te groot (hooguit 8 MB).": "Deze PDF is veels te groot (ten ’oogste 8 MB).",
  "Dit bestand is geen PDF.": "Dit bestand is gin PDF.",
  "Deze PDF kan niet worden geopend. Staat er een wachtwoord op?": "Deze PDF krieg ik nie open. Zit d’r misschien een wachtwoord op?",
  "Deze PDF heeft te veel bladzijden. Bewaar alleen de bladzijden van het recept.": "Deze PDF ’eit veels te vee bladziejen. Bewaer allene de bladziejen van ’t recept.",
  "Chefke kon dit document niet lezen.": "Chefke kon mee dit document niks beginnen.",
  "Importeren lukt niet: in dit document staat niets wat op een recept lijkt.": "Importeren lukt nie: in dit document staet niks wat op een recept liekt.",
  'Op deze pagina is geen recept gevonden. Klopt de link?': 'Op deze pagina staot gin recept. Klopt de link wel?',
  'Uit dit Instagram-bericht kon Chefke geen recept halen. Het recept moet in het onderschrift (de caption) staan om het te kunnen importeren.':
    'Uut dit Instagram-bericht kon Chefke gin recept ’aelen. ’t Recept moet in ’t onderschrift (de caption) staen om ’t te kunnen importeren.',
  'Er ging iets mis bij het lezen van de link. Probeer het nog eens.': 'Er gieng iets mis bie ’t lezen van de link. Probeer ’t nog ’s.',
  'Chefke gaf een fout.': 'Chefke deed effen moeilijk.',
  'Chefke kon deze foto niet lezen.': 'Chefke kon mee deze foto niks beginnen.',
  'Chefke kon deze pagina niet lezen.': 'Chefke kon mee deze pagina niks beginnen.',
  'Chefke gaf geen antwoord.': 'Chefke gaf gin antwoord.',
  'Daar kan ik je niet mee helpen.': 'Daor kan ’k joe nie mee ’elpen.',
  'Er ging iets mis bij de chat. Probeer het nog eens.': 'Er gieng iets mis bie ’t klappen. Probeer ’t nog ’s.',
  'Betalen is nog niet ingesteld.': 'Betalen is nog nie ingesteld.',
  'Je hebt nog geen betaald abonnement.': 'Ge ’ei nog gin betaald abonnement.',
  'Onbekend abonnement.': 'Da abonnement kenne we nie.',
  'Stripe gaf een fout. Probeer het later nog eens.': 'Stripe deed moeilijk. Probeer ’t straks nog ’s.',
  'Plak een lijstje of kies een foto.': 'Plak e lijstje of kies e foto.',
  'Ik vond er geen boodschappen in.': '’k Vond er gin commissies in.',
  'Kies een foto of PDF van de bon.': 'Kies e foto of PDF van de bon.',
  'Ik zie hier geen kassabon in. Probeer een scherpere foto.': '’k Zie ’ier gin kassabon in. Probeer e scherpere foto.',
  'Deze PDF is te lang voor een kassabon.': 'Deze PDF is te lank voe een kassabon.',
  'Scan eerst minstens 3 bonnen, dan kan ik zinnige tips geven.': 'Scan eest minstens 3 bonnen, dan kan ’k zinnige tips geven.',
  'Er ging iets mis bij het lezen. Probeer het nog eens.': 'Er gieng iets mis bie ’t lezen. Probeer ’t nog ’s.',
  'Meldingen zijn nog niet ingesteld.': 'Meldingen staon nog nie aan.',
};

const PATRONEN: [RegExp, string][] = [
  [/^Chefke heeft vandaag al (\d+) recepten voor je ingelezen \(limiet (\d+)\)\.$/, 'Chefke heeft vandaag al $1 recepkes veur oe ingelezen (limiet $2). Morgen kan het weer!'],
  [/^Chefke heeft deze week al (\d+) recepten voor je ingelezen \(limiet (\d+)\)\.$/, 'Chefke heeft deze week al $1 recepkes veur oe ingelezen (limiet $2). Volgende week kan het weer!'],
  [/^"(.+)" is geen geldig websiteadres\.$/, '"$1" is gin goei websiteadres.'],
  [/^De website gaf een fout \((\d+)\)\. Probeer het later nog eens\.$/, 'De website gaf een fout ($1). Probeer het straks nog ’s.'],
  [/^Je hebt vandaag al (\d+) (.+) gebruikt \(limiet (\d+)\)\.$/, 'Ge hebt vandaag al $1 $2 gebruikt (limiet $3). Morgen kan het weer!'],
  [/^Je hebt deze week al (\d+) (.+) gebruikt \(limiet (\d+)\)\.$/, 'Ge hebt deze week al $1 $2 gebruikt (limiet $3). Volgende week kan het weer, of neem Hulpkok voor €1,50 per maand!'],
  [/^Dit zit niet in het abonnement (.+)\.$/, 'Da zit nie in oew abonnement $1.'],
];

const PATRONEN_ZEEUWS: [RegExp, string][] = [
  [/^Chefke heeft vandaag al (\d+) recepten voor je ingelezen \(limiet (\d+)\)\.$/, 'Chefke ’eit vandaege al $1 recepten vo joe ingelezen (limiet $2). Morgen kan ’t weer!'],
  [/^Chefke heeft deze week al (\d+) recepten voor je ingelezen \(limiet (\d+)\)\.$/, 'Chefke ’eit deze weke al $1 recepten vo joe ingelezen (limiet $2). Volgende weke kan ’t weer!'],
  [/^Je hebt vandaag al (\d+) (.+) gebruikt \(limiet (\d+)\)\.$/, 'Ge ’ei vandaege al $1 $2 gebruukt (limiet $3). Morgen kan ’t weer!'],
  [/^Je hebt deze week al (\d+) (.+) gebruikt \(limiet (\d+)\)\.$/, 'Ge ’ei deze week al $1 $2 gebruukt (limiet $3). Volgende week kan ’t weer, of neem Hulpkok voor €1,50 per maand!'],
  [/^Dit zit niet in het abonnement (.+)\.$/, 'Da zit nie in je abonnement $1.'],
];

export function melding(text: string, lang: Lang): string {
  if (lang === 'nl') return text;
  if (lang === 'zeeuws') {
    if (text in ZEEUWS) return ZEEUWS[text];
    for (const [re, to] of PATRONEN_ZEEUWS) if (re.test(text)) return text.replace(re, to);
    return text;
  }
  if (text in VAST) return VAST[text];
  for (const [re, to] of PATRONEN) if (re.test(text)) return text.replace(re, to);
  return text;
}

/** Zet het `error`-veld van een JSON-foutantwoord om naar de gevraagde taal. */
export async function vertaalAntwoord(res: Response, lang: Lang): Promise<Response> {
  if (lang === 'nl' || res.ok || !(res.headers.get('Content-Type') ?? '').includes('application/json')) return res;
  const body = await res.json().catch(() => null);
  if (!body || typeof body.error !== 'string') return res;
  return new Response(JSON.stringify({ ...body, error: melding(body.error, lang) }), { status: res.status, headers: res.headers });
}

/** Leest `lang` uit de aanvraag zonder de body op te maken voor de functie zelf. */
export async function taalVan(req: Request): Promise<Lang> {
  if (req.method !== 'POST') return 'brabants';
  const body = await req.clone().json().catch(() => null);
  return kiesTaal(body?.lang);
}
