// Teksten van de pushmeldingen in de taal van het toestel (Brabants, Zeeuws-Vlaams of Nederlands).
// Elke soort kan de gebruiker apart uitzetten (push_prefs.off). Zie de Edge Function 'meldingen'.
import type { Lang } from './taal.ts';

export const SOORTEN = ['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering', 'aanvraag', 'uitgaven', 'nieuw'] as const;
export type Soort = (typeof SOORTEN)[number] | 'test';

export interface Item {
  ref?: string | null;
  text?: string | null;
  extra?: { day?: string; moment?: string } | null;
}

export interface Melding {
  title: string;
  body: string;
  url: string; // route in de app (HashRouter), bv. '#/boodschappen'
  tag: string; // zelfde tag = vervangt de vorige melding op het toestel
}

type Teksten = Record<Lang, string>;

const T = {
  iemand: { brabants: 'Iemand', zeeuws: 'Iemand', nl: 'Iemand' },
  meer: { brabants: 'nog {n} dingen', zeeuws: 'nog {n} dingen', nl: '{n} andere' },
  vandaagDag: { brabants: 'vandaag', zeeuws: 'vandaeg', nl: 'vandaag' },
  morgenDag: { brabants: 'morgen', zeeuws: 'morgen', nl: 'morgen' },

  receptTitel: { brabants: 'Nieuw recepke', zeeuws: 'Nieuw recept', nl: 'Nieuw recept' },
  recept1: { brabants: '{naam} hee “{titel}” toegevoegd.', zeeuws: '{naam} ’eit “{titel}” toegevoegd.', nl: '{naam} heeft “{titel}” toegevoegd.' },
  receptN: {
    brabants: '{naam} hee {n} recepkes toegevoegd: {lijst}.',
    zeeuws: '{naam} ’eit {n} recepten toegevoegd: {lijst}.',
    nl: '{naam} heeft {n} recepten toegevoegd: {lijst}.',
  },

  boodschappenTitel: { brabants: 'Boodschappenlijstje', zeeuws: 'Commissies', nl: 'Boodschappenlijst' },
  boodschappen: {
    brabants: '{naam} hee {lijst} op ’t lijstje gezet.',
    zeeuws: '{naam} ’eit {lijst} op ’t lijstje gezet.',
    nl: '{naam} zette {lijst} op de lijst.',
  },
  afgevinktTitel: { brabants: 'Boodschappen afgevinkt', zeeuws: 'Commissies afgevinkt', nl: 'Boodschappen afgevinkt' },
  afgevinkt: { brabants: '{naam} hee {lijst} afgevinkt.', zeeuws: '{naam} ’eit {lijst} afgevinkt.', nl: '{naam} heeft {lijst} afgevinkt.' },

  weekmenuTitel: { brabants: 'Weekmenu', zeeuws: 'Weekmenu', nl: 'Weekmenu' },
  weekmenu1: {
    brabants: '{naam} hee “{titel}” op ’t weekmenu gezet ({dag}).',
    zeeuws: '{naam} ’eit “{titel}” op ’t weekmenu gezet ({dag}).',
    nl: '{naam} zette “{titel}” op het weekmenu ({dag}).',
  },
  weekmenuN: {
    brabants: '{naam} hee {n} gerechten op ’t weekmenu gezet: {lijst}.',
    zeeuws: '{naam} ’eit {n} gerechten op ’t weekmenu gezet: {lijst}.',
    nl: '{naam} zette {n} gerechten op het weekmenu: {lijst}.',
  },

  huisgenootTitel: { brabants: 'Nieuwe huisgenoot', zeeuws: 'Nieuwe ’uusgenoot', nl: 'Nieuwe huisgenoot' },
  huisgenoot: {
    brabants: '{naam} doet nu ook mee in {huishouden}.',
    zeeuws: '{naam} doe nu ok mee in {huishouden}.',
    nl: '{naam} doet nu ook mee in {huishouden}.',
  },

  aanvraagTitel: { brabants: 'Iemand wil meedoen', zeeuws: 'Iemand wil meedoen', nl: 'Iemand wil meedoen' },
  aanvraag: {
    brabants: '{naam} vraagt of ie mee mag doen in {huishouden}. Laat ’m toe onder Meer.',
    zeeuws: '{naam} vraegt of ie mee mag doen in {huishouden}. Laet ’m toe onder Meer.',
    nl: '{naam} vraagt of die mee mag doen in {huishouden}. Laat diegene toe onder Meer.',
  },
  aanvraagN: {
    brabants: '{n} mensen vragen of ze mee mogen doen in {huishouden}: {lijst}. Laat ze toe onder Meer.',
    zeeuws: '{n} mensen vraegen of ze mee mogen doen in {huishouden}: {lijst}. Laet ze toe onder Meer.',
    nl: '{n} mensen vragen of ze mee mogen doen in {huishouden}: {lijst}. Laat ze toe onder Meer.',
  },

  // Alleen het diner van vanavond
  vandaagTitel: { brabants: 'Vanavond aan tafel', zeeuws: 'Vanavond an taofel', nl: 'Vanavond aan tafel' },
  vandaag: {
    brabants: 'Vanavond eten we {lijst}. Smakelijk eten!',
    zeeuws: 'Vanavond eten we {lijst}. Smakelijk!',
    nl: 'Vanavond eten we {lijst}. Eet smakelijk!',
  },

  ontbijt: { brabants: 'ontbijt', zeeuws: 'ontbiet', nl: 'ontbijt' },
  tussendoor: { brabants: 'tussendoor', zeeuws: 'tussendoor', nl: 'tussendoor' },
  lunch: { brabants: 'lunch', zeeuws: 'lunch', nl: 'lunch' },
  diner: { brabants: 'avondeten', zeeuws: 'avondeten', nl: 'diner' },
  snack: { brabants: 'snack', zeeuws: 'snack', nl: 'snack' },
  toetje: { brabants: 'toetje', zeeuws: 'toetje', nl: 'toetje' },

  herinneringTitel: { brabants: 'Wa eten we?', zeeuws: 'Wa eten we?', nl: 'Wat eten we?' },
  herinneringIdee: {
    brabants: 'Weet ge al wa ge de komende dagen wilt eten? Misschien “{titel}”?',
    zeeuws: 'Weet je al wa je de komende daegen wil eten? Misschien “{titel}”?',
    nl: 'Weet je al wat je de komende dagen wilt eten? Misschien “{titel}”?',
  },
  herinnering: {
    brabants: 'Weet ge al wa ge de komende dagen wilt eten? Vraag Chefke ’s om een idee.',
    zeeuws: 'Weet je al wa je de komende daegen wil eten? Vraag Chefke ’s achter e idee.',
    nl: 'Weet je al wat je de komende dagen wilt eten? Vraag Chefke om een idee.',
  },

  focus_boodschappenTitel: { brabants: "Stao alles erop?", zeeuws: "Stae alles d’rop?", nl: "Staat alles erop?" },
  focus_boodschappen: { brabants: "Zet oew boodschappen alvast op de lijst, dan vergeette niks in de winkel.", zeeuws: "Zet je commissies alvast op de lieste, dan vergit je niks in de winkel.", nl: "Zet je boodschappen alvast op de lijst, dan vergeet je niets in de winkel." },
  focus_weekmenuTitel: { brabants: "Oew weekmenu wacht", zeeuws: "Je weekmenu wacht", nl: "Je weekmenu wacht" },
  focus_weekmenu: { brabants: "Plan efkes wa ge de komende dagen eet.", zeeuws: "Plan efjes wa je de komende daegen eet.", nl: "Plan even wat je de komende dagen eet." },
  focus_receptenTitel: { brabants: "Trek in iets lekkers?", zeeuws: "Trek in wat lekkers?", nl: "Trek in iets lekkers?" },
  focus_recepten: { brabants: "Oew recepkes staon veur oe klaor.", zeeuws: "Je recepkes stae voe je klaer.", nl: "Je recepkes staan voor je klaar." },
  focus_chefkeTitel: { brabants: "Chefke hee ideeën", zeeuws: "Chefke eit ideeën", nl: "Chefke heeft ideeën" },
  focus_chefke: { brabants: "Vraog Chefke ’s wa ge vanavond kunt maoken.", zeeuws: "Vraag Chefke ’s wa je vanaevend kan maeken.", nl: "Vraag Chefke wat je vanavond kunt maken." },
  focus_uitgavenTitel: { brabants: "Nog bonnekes liggen?", zeeuws: "Nog bonnetjes liggen?", nl: "Nog bonnetjes liggen?" },
  focus_uitgaven: { brabants: "Scan ze efkes, dan zie de wa ge aon boodschappen uitgeeft.", zeeuws: "Scan ze efjes, dan zie je wa je an commissies uutgeeft.", nl: "Scan ze even, dan zie je wat je aan boodschappen uitgeeft." },

  uitgavenTitel: { brabants: 'Boodschappen in cijfers', zeeuws: 'Commissies in ciefers', nl: 'Boodschappen in cijfers' },
  uitgavenWeek: {
    brabants: 'Deze week hedde {bedrag} aan boodschappen uitgegeven.',
    zeeuws: 'Deze weke è je {bedrag} an commissies uutgegeve.',
    nl: 'Deze week hebben jullie {bedrag} aan boodschappen uitgegeven.',
  },
  uitgavenMaand: {
    brabants: 'Deze maand hedde {bedrag} aan boodschappen uitgegeven.',
    zeeuws: 'Deze maend è je {bedrag} an commissies uutgegeve.',
    nl: 'Deze maand hebben jullie {bedrag} aan boodschappen uitgegeven.',
  },

  nieuwTitel: { brabants: 'Nieuw in Recepkes', zeeuws: 'Nieuw in Recepkes', nl: 'Nieuw in Recepkes' },

  testTitel: { brabants: 'Recepkes', zeeuws: 'Recepkes', nl: 'Recepkes' },
  test: {
    brabants: 'Zo ziet unne melding eruit. Het werkt!',
    zeeuws: 'Zo ziet e melding eruit. ’t Werkt!',
    nl: 'Zo ziet een melding eruit. Het werkt!',
  },
} satisfies Record<string, Teksten>;

const FOCUS = ['boodschappen', 'weekmenu', 'recepten', 'chefke', 'uitgaven'] as const;
const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

function vul(t: Teksten, lang: Lang, params: Record<string, string | number> = {}): string {
  return t[lang].replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/** "Melk" → "melk" in een zin (maar "IJsbergsla" en "AH-brood" blijven staan). */
function inZin(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}

/** "melk, brood en eieren" of "melk, brood, eieren en nog 4 dingen". */
export function opsomming(namen: string[], lang: Lang, max = 3): string {
  const uniek = [...new Set(namen.map((n) => n.trim()).filter(Boolean))];
  if (uniek.length <= max) {
    return uniek.length <= 1 ? (uniek[0] ?? '') : `${uniek.slice(0, -1).join(', ')} en ${uniek[uniek.length - 1]}`;
  }
  return `${uniek.slice(0, max).join(', ')} en ${vul(T.meer, lang, { n: uniek.length - max })}`;
}

const MOMENTEN = ['ontbijt', 'tussendoor', 'lunch', 'diner', 'snack', 'toetje'] as const;
/** Moment van de dag voor in een melding; het diner noemen we niet apart (dat is de standaard). */
export function momentNaam(moment: string | undefined, lang: Lang): string {
  if (!moment || moment === 'diner' || !(MOMENTEN as readonly string[]).includes(moment)) return '';
  return vul(T[moment as (typeof MOMENTEN)[number]], lang);
}

/** Dagnaam voor het weekmenu; "vandaag" en "morgen" als dat zo is. vandaag = 'JJJJ-MM-DD' (Nederlandse tijd). */
export function dagNaam(day: string, lang: Lang, vandaag: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const v = new Date(`${vandaag}T12:00:00Z`);
  const verschil = Math.round((d.getTime() - v.getTime()) / 86_400_000);
  if (verschil === 0) return vul(T.vandaagDag, lang);
  if (verschil === 1) return vul(T.morgenDag, lang);
  return DAGEN[d.getUTCDay()];
}

/** De melding voor een (gebundelde) gebeurtenis in het huishouden. */
export function maakMelding(
  soort: Soort,
  lang: Lang,
  data: { naam?: string | null; huishouden?: string | null; items?: Item[]; vandaag?: string; suggestie?: string | null; focus?: string | null; titels?: string[]; week?: number; maand?: number; tekst?: string },
): Melding {
  const naam = data.naam?.trim() || vul(T.iemand, lang);
  const items = data.items ?? [];
  const teksten = items.map((i) => i.text ?? '').filter(Boolean);
  switch (soort) {
    case 'recept': {
      const een = items.length === 1;
      return {
        title: vul(T.receptTitel, lang),
        body: een ? vul(T.recept1, lang, { naam, titel: teksten[0] ?? '' }) : vul(T.receptN, lang, { naam, n: items.length, lijst: opsomming(teksten, lang) }),
        url: een && items[0].ref ? `#/recepten/${items[0].ref}` : '#/recepten',
        tag: een && items[0].ref ? `recept-${items[0].ref}` : 'recept',
      };
    }
    case 'boodschappen':
      return {
        title: vul(T.boodschappenTitel, lang),
        body: vul(T.boodschappen, lang, { naam, lijst: opsomming(teksten.map(inZin), lang) }),
        url: '#/boodschappen',
        tag: 'boodschappen',
      };
    case 'afgevinkt':
      return {
        title: vul(T.afgevinktTitel, lang),
        body: vul(T.afgevinkt, lang, { naam, lijst: opsomming(teksten.map(inZin), lang) }),
        url: '#/boodschappen',
        tag: 'afgevinkt',
      };
    case 'weekmenu': {
      const een = items.length === 1;
      const dag = items[0]?.extra?.day;
      return {
        title: vul(T.weekmenuTitel, lang),
        body: een
          ? vul(T.weekmenu1, lang, { naam, titel: teksten[0] ?? '', dag: [dag && data.vandaag ? dagNaam(dag, lang, data.vandaag) : '', momentNaam(items[0]?.extra?.moment, lang)].filter(Boolean).join(', ') }).replace(' ()', '')
          : vul(T.weekmenuN, lang, { naam, n: items.length, lijst: opsomming(teksten, lang) }),
        url: '#/weekmenu',
        tag: 'weekmenu',
      };
    }
    case 'huisgenoot':
      return {
        title: vul(T.huisgenootTitel, lang),
        body: vul(T.huisgenoot, lang, { naam: teksten[0] || naam, huishouden: data.huishouden ?? '' }),
        url: '#/instellingen',
        tag: 'huisgenoot',
      };
    case 'aanvraag':
      return {
        title: vul(T.aanvraagTitel, lang),
        body: items.length > 1
          ? vul(T.aanvraagN, lang, { n: items.length, lijst: opsomming(teksten, lang), huishouden: data.huishouden ?? '' })
          : vul(T.aanvraag, lang, { naam: teksten[0] || naam, huishouden: data.huishouden ?? '' }),
        url: '#/instellingen',
        tag: 'aanvraag',
      };
    case 'vandaag':
      return {
        title: vul(T.vandaagTitel, lang),
        body: vul(T.vandaag, lang, { lijst: opsomming(data.titels ?? [], lang) }),
        url: '#/weekmenu',
        tag: 'vandaag',
      };
    case 'herinnering': {
      // Afgestemd op wat iemand het meest gebruikte; anders de algemene vraag
      const focus = FOCUS.find((f) => f === data.focus);
      const idee = data.suggestie && (!focus || focus === 'weekmenu' || focus === 'recepten') ? data.suggestie : null;
      return {
        title: vul(focus ? T[`focus_${focus}Titel`] : T.herinneringTitel, lang),
        body: idee ? vul(T.herinneringIdee, lang, { titel: idee }) : vul(focus ? T[`focus_${focus}`] : T.herinnering, lang),
        url: idee ? '#/weekmenu' : !focus || focus === 'chefke' ? '#/chef' : `#/${focus}`,
        tag: 'herinnering',
      };
    }
    case 'uitgaven': {
      const euro = (n: number) => `€ ${n.toFixed(2).replace('.', ',')}`;
      return {
        title: vul(T.uitgavenTitel, lang),
        body: [
          data.week ? vul(T.uitgavenWeek, lang, { bedrag: euro(data.week) }) : '',
          data.maand ? vul(T.uitgavenMaand, lang, { bedrag: euro(data.maand) }) : '',
        ].filter(Boolean).join(' '),
        url: '#/uitgaven',
        tag: 'uitgaven',
      };
    }
    case 'nieuw':
      return { title: vul(T.nieuwTitel, lang), body: data.tekst ?? '', url: '#/nieuw', tag: 'nieuw' };
    case 'test':
      return { title: vul(T.testTitel, lang), body: vul(T.test, lang), url: '#/instellingen', tag: 'test' };
  }
}
