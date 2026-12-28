import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Gift, CalendarPlus, Camera, Check, ChefHat, ClipboardPaste, Flag, ImageIcon, RotateCcw, Send, ShoppingCart, Utensils } from 'lucide-react';
import { useAuth, useHouseholdId } from '../lib/auth';
import { addMeal, addShoppingItem, getAiQuota, listShopping, setRecipeImage, type AiQuota } from '../lib/api';
import { loadChat, pagePath, reportChat, saveChat, sendChat, type ChatAction, type ChatMessage, type ChatRecipe } from '../lib/chat';
import type { RecipeDraft } from '../import';
import { photoImporter } from '../import/photo';
import { toISODate } from '../lib/dates';
import { useAsync } from '../lib/useAsync';
import { wrappedOpen } from '../../supabase/functions/_shared/uitgaven';
import Aanbiedingen from '../components/Aanbiedingen';
import { leesAanbiedingInstellingen } from '../lib/aanbiedingen';
import { isPdf, toJpegBase64 } from '../import/aiPhoto';
import { urlImporter } from '../import/url';
import { ownLinkRoute } from '../lib/links';
import { plural, t } from '../i18n';
import { gebruik } from '../lib/analytics';

const newId = () => Math.random().toString(36).slice(2);

/** Eerste link in een bericht, bv. een Instagram-post of receptensite */
const findUrl = (text: string) => text.match(/https?:\/\/[^\s<>"]+/i)?.[0] ?? text.match(/\b(?:www\.)?instagram\.com\/[^\s<>"]+/i)?.[0] ?? null;

/** Startscherm: vraag Chef(ke) wat je wilt doen. */
export default function Chef() {
  const householdId = useHouseholdId();
  const { displayName } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadChat(householdId));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const limitReached = quota?.chat_limit != null && quota.chat_remaining === 0;
  // Teller alleen tonen als je bijna door je berichten heen bent
  const quotaLow = quota?.chat_limit != null && (quota.chat_remaining ?? 0) <= 5;
  const [progress, setProgress] = useState<{ f: number; label: string } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const veld = useRef<HTMLTextAreaElement>(null);
  // Gekozen foto's waarvan nog niet bekend is wat ermee moet
  const [fotos, setFotos] = useState<File[]>([]);
  const { data: aanbod } = useAsync(() => leesAanbiedingInstellingen(householdId));
  // Invoerveld groeit mee met de regels; browsers zonder field-sizing (oudere iPhones) doen dat niet zelf
  useEffect(() => {
    const el = veld.current;
    if (!el || CSS.supports('field-sizing', 'content')) return;
    el.style.height = '40px';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  useEffect(() => {
    getAiQuota().then(setQuota);
  }, []);
  useEffect(() => {
    saveChat(householdId, messages);
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [householdId, messages, busy, fotos]);

  const suggestions = [
    t('Ik wil een recept toevoegen'),
    t('Maak een weekmenu voor me'),
    t('Wat zullen we vandaag eten?'),
    t('Geef me een idee voor iets nieuws'),
    t('Wat kan ik maken met wat ik in huis heb?'),
    ...(aanbod?.aan ? [t('Wat is er in de aanbieding van mijn lijst?')] : []),
  ];

  /** Recept inlezen van een foto of link en als kaartje in de chat zetten. */
  async function importRecipe(userText: string, run: (onProgress: (f: number, label: string) => void) => Promise<RecipeDraft>) {
    setMessages((m) => [...m, { id: newId(), role: 'user', text: userText }]);
    setInput('');
    setBusy(true);
    try {
      const draft = await run((f, label) => setProgress({ f, label }));
      setMessages((m) => [...m, {
        id: newId(),
        role: 'assistant',
        text: t('Ik heb het recept "{title}" ingelezen. Kijk het even na en sla het op.', { title: draft.title || t('zonder naam') }),
        actions: [{ type: 'draft', draft }],
      }]);
      getAiQuota().then((q) => q && setQuota(q));
    } catch (e) {
      setMessages((m) => [...m, { id: newId(), role: 'assistant', text: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy) return;
    // Een gedeeld recept of uitnodiging van Recepkes zelf: meteen openen in de app
    const own = ownLinkRoute(msg);
    if (own) {
      setInput('');
      return navigate(own);
    }
    const url = findUrl(msg);
    if (url) return importRecipe(msg, (onProgress) => urlImporter.run(url, onProgress));
    if (limitReached) return;
    await chat(msg);
  }

  /** Bericht (eventueel met foto's) aan Chefke. */
  async function chat(msg: string, files: File[] = []) {
    const next: ChatMessage[] = [...messages, { id: newId(), role: 'user', text: msg }];
    setMessages(next);
    setInput('');
    setBusy(true);
    try {
      const images = await Promise.all(files.slice(0, 2).map(async (f) => ({ media_type: 'image/jpeg', data: await toJpegBase64(f) })))
        .catch(() => { throw new Error(t('Ik kon die foto niet openen. Probeer een andere foto.')); });
      const res = await sendChat(next, images.length ? images : undefined);
      setMessages((m) => [...m, { id: newId(), role: 'assistant', text: res.reply, actions: res.actions, reported: res.reported }]);
      if (res.quota) setQuota(res.quota);
    } catch (e) {
      setMessages((m) => [...m, { id: newId(), role: 'assistant', text: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  }

  // Mag de app zelf op het klembord kijken (Android/computer, na toestemming; een iPhone nooit), dan tonen we
  // de knop alleen als er een link op staat. Anders staat er een klein plak-icoon in de chatbalk.
  const [klembord, setKlembord] = useState<{ magKijken: boolean; link: string | null }>({ magKijken: false, link: null });
  const gebruikteLink = useRef<string | null>(null);
  async function kijkOpKlembord() {
    try {
      const status = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
      if (status.state !== 'granted') return setKlembord({ magKijken: false, link: null });
      const link = findUrl(await navigator.clipboard.readText());
      setKlembord({ magKijken: true, link: link === gebruikteLink.current ? null : link });
    } catch {
      /* niet ondersteund: het icoon blijft */
    }
  }
  useEffect(() => {
    const kijk = () => {
      if (document.visibilityState === 'visible') kijkOpKlembord();
    };
    kijk();
    window.addEventListener('focus', kijk);
    document.addEventListener('visibilitychange', kijk);
    return () => {
      window.removeEventListener('focus', kijk);
      document.removeEventListener('visibilitychange', kijk);
    };
  }, []);

  /** Link van het klembord lezen. Kan alleen na een tik; een iPhone vraagt dan zelf nog om "Plak". */
  async function leesKlembord() {
    const meld = (text: string) => setMessages((m) => [...m, { id: newId(), role: 'assistant', text, error: true }]);
    let tekst: string;
    try {
      tekst = await navigator.clipboard.readText();
    } catch {
      return meld(t('Ik kon je klembord niet lezen. Tik op „Plak” als je telefoon daarom vraagt, of plak de link zelf in het veld.'));
    }
    const link = findUrl(tekst);
    if (!link) return meld(t('Op je klembord staat geen link. Kopieer eerst de link van het recept.'));
    gebruik('Gekopieerde link uitlezen');
    gebruikteLink.current = link;
    setKlembord((k) => ({ ...k, link: null }));
    send(link);
  }

  function onPhotos(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, 4);
    if (fileInput.current) fileInput.current.value = '';
    if (!files.length || busy) return;
    const pdf = files.find(isPdf);
    if (pdf) {
      setFotos([]);
      importRecipe(`📄 ${pdf.name}`, (onProgress) => photoImporter.run([pdf], onProgress));
      return;
    }
    // Met een vraag erbij getypt: die aan Chefke stellen. Anders eerst kiezen wat er met de foto moet.
    if (input.trim() && !limitReached) {
      gebruik('Wat kan ik maken (foto)');
      chat(`📷 ${input.trim()}`, files);
    } else setFotos(files);
  }

  function leesRecept() {
    const files = fotos;
    setFotos([]);
    importRecipe(
      plural(files.length, '📷 {n} foto van een recept', '📷 {n} foto’s van een recept'),
      (onProgress) => photoImporter.run(files, onProgress),
    );
  }

  function watKanIk() {
    const files = fotos;
    setFotos([]);
    gebruik('Wat kan ik maken (foto)');
    chat(`📷 ${t('Wat kan ik hiermee maken?')}`, files);
  }

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  function markDone(id: string, index: number) {
    setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, done: [...(m.done ?? []), index] } : m)));
  }

  async function report(id: string) {
    const reason = prompt(t('Wat wilde je doen? (mag leeg blijven)'));
    if (reason === null) return;
    const upTo = messages.slice(0, messages.findIndex((m) => m.id === id) + 1);
    try {
      await reportChat(upTo, reason);
      setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, reported: true } : m)));
    } catch (e) {
      alert((e as Error).message);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }


  if (quota?.chat_limit === 0) {
    return (
      <main className="page chat-page">
        <h1 className="row"><ChefHat size={26} /> <span>{t('Chef')}</span></h1>
        <div className="chat-log">
          <div className="bubble assistant">
            {displayName ? t('Hoi {name}!', { name: displayName }) : t('Hoi!')}{' '}
            {t('Chat met Chef zit niet in jouw abonnement ({plan}). Met Hulpkok of Chef-kok help ik je met weekmenu’s, ideeën en recepten.', { plan: quota.plan_name })}
          </div>
          <div className="bubble assistant">
            {t('Wat wil je doen?')}
            <Link className="button action-btn" to="/recepten/nieuw">{t('Recept toevoegen')}</Link>
            <Link className="button action-btn" to="/weekmenu">{t('Weekmenu maken')}</Link>
            <Link className="button action-btn" to="/boodschappen">{t('Boodschappenlijst')}</Link>
          </div>
        </div>
      </main>
    );
  }

  const kanPlakken = typeof navigator.clipboard?.readText === 'function';
  const metKlembord = !!klembord.link && !input && !busy && !fotos.length;

  return (
    <main className={`page chat-page${metKlembord ? ' met-klembord' : ''}`}>
      <header className="row between">
        <h1 className="row"><ChefHat size={26} /> <span>{t('Chef')}</span></h1>
        {messages.length > 0 && (
          <button className="link" onClick={() => setMessages([])} disabled={busy}>
            <RotateCcw size={16} /> {t('Nieuw gesprek')}
          </button>
        )}
      </header>

      <div className="chat-log" aria-live="polite">
        <div className="bubble assistant">
          {displayName ? t('Hoi {name}! Wat wil je doen?', { name: displayName }) : t('Hoi! Wat wil je doen?')}
          <div className="muted small">{t('Ik kan je helpen met recepten toevoegen, een weekmenu maken, ideeën en de boodschappenlijst.')}</div>
          <div className="muted small">{t('Stuur me een foto of link (bv. Instagram) van een recept, dan zet ik het voor je klaar.')}</div>
        </div>
        {messages.length === 0 && wrappedOpen(toISODate(new Date())) && (
          <Link className="button wrapped-knop" to="/wrapped"><Gift size={18} /> {t('Jullie Recepkes Wrapped staat klaar')}</Link>
        )}
        {messages.length === 0 && (
          <div className="chips">
            {suggestions.map((s) => (
              <button key={s} className="chip" onClick={() => send(s)} disabled={busy || limitReached}>{s}</button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}${m.error ? ' error' : ''}`}>
            {m.text && <p>{m.text.replace(/\*\*/g, '')}</p>}
            {m.actions?.map((a, i) => (
              <ActionCard key={i} action={a} done={m.done?.includes(i) ?? false} onDone={() => markDone(m.id, i)} />
            ))}
            {m.role === 'assistant' && (m.reported || m.id === lastAssistantId) && (
              m.reported
                ? <span className="muted small report-done"><Check size={14} /> {t('Doorgegeven, bedankt!')}</span>
                : <button className="link small report-btn" onClick={() => report(m.id)}><Flag size={13} /> {t('Hier kwam ik niet uit')}</button>
            )}
          </div>
        ))}
        {fotos.length > 0 && !busy && (
          <div className="bubble assistant">
            {t('Wat moet ik met je foto doen?')}
            <button className="button action-btn" onClick={leesRecept}>{t('Recept inlezen')}</button>
            <button className="button action-btn" onClick={watKanIk} disabled={limitReached}>{t('Wat kan ik hiermee maken?')}</button>
            <button className="link small" onClick={() => setFotos([])}>{t('Annuleren')}</button>
          </div>
        )}
        {busy && (progress ? (
          <div className="bubble assistant voortgang">
            <span>{progress.label}</span>
            <progress max={1} value={progress.f} />
          </div>
        ) : (
          <div className="bubble assistant typing">{t('Chef denkt na…')}</div>
        ))}
        <div ref={bottom} className="chat-end" />
      </div>

      <div className="chat-bar">
        {quotaLow && (
          <p className="chat-quota">
            {quota!.period === 'week'
              ? t('Nog {n} van {limit} berichten deze week', { n: quota!.chat_remaining ?? 0, limit: quota!.chat_limit! })
              : t('Nog {n} van {limit} berichten vandaag', { n: quota!.chat_remaining ?? 0, limit: quota!.chat_limit! })}
          </p>
        )}
        {metKlembord && (
          <button type="button" className="chip klembord" onClick={leesKlembord}>
            <ClipboardPaste size={15} /> {t('Gekopieerde link uitlezen')}
          </button>
        )}
        <form className="chat-input" onSubmit={onSubmit}>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,application/pdf"
            multiple
            hidden
            onChange={(e) => onPhotos(e.target.files)}
          />
          <button
            type="button"
            className="icon-btn ghost"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
            aria-label={t('Foto of PDF sturen')}
            title={t('Foto of PDF sturen')}
          >
            <Camera size={20} />
          </button>
          {kanPlakken && !klembord.magKijken && (
            <button type="button" className="icon-btn ghost" disabled={busy} onClick={leesKlembord} aria-label={t('Gekopieerde link uitlezen')} title={t('Gekopieerde link uitlezen')}>
              <ClipboardPaste size={20} />
            </button>
          )}
          <textarea
            ref={veld}
            rows={1}
            enterKeyHint="enter"
            value={input}
            maxLength={2000}
            placeholder={limitReached ? (quota?.period === 'week' ? t('Weeklimiet; link of foto kan nog') : t('Daglimiet; link of foto kan nog')) : t('Vraag of plak een link…')}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // Enter is een nieuwe regel; versturen doe je met de knop (of Ctrl/Cmd+Enter op een toetsenbord)
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send(input);
              }
            }}
            aria-label={t('Bericht')}
          />
          <button className="primary icon-btn" disabled={busy || !input.trim() || (limitReached && !findUrl(input))} aria-label={t('Versturen')}>
            <Send size={18} />
          </button>
        </form>
      </div>
    </main>
  );
}

function toDraft(r: ChatRecipe): RecipeDraft {
  return {
    title: r.title,
    description: r.description ?? undefined,
    servings: r.servings,
    prep_minutes: r.prep_minutes,
    tags: r.tags,
    steps: r.steps,
    ingredients: r.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit || null, note: i.note, category: i.category })),
    notice: t('Dit recept is voorgesteld door Chef. Kijk het even na en sla het op.'),
  };
}

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });

function OffersCard({ action }: { action: Extract<ChatAction, { type: 'offers' }> }) {
  const [open, setOpen] = useState<string | null>(action.items[0]?.term ?? null);
  if (Date.now() - action.opgehaald > 24 * 3600e3) return <p className="muted small">{t('Deze aanbiedingen zijn verlopen; vraag het opnieuw.')}</p>;
  return <Aanbiedingen items={action.items} open={open} onOpen={setOpen} />;
}

/** Recepten die (deels) kunnen met wat je in huis hebt; wat mist kan op de boodschappenlijst. */
function MatchCard({ action }: { action: Extract<ChatAction, { type: 'recipe_matches' }> }) {
  const householdId = useHouseholdId();
  const [toegevoegd, setToegevoegd] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function opLijst(m: (typeof action.matches)[number]) {
    setBusy(true);
    setError(null);
    try {
      const existing = await listShopping();
      for (const i of m.missing) {
        await addShoppingItem(householdId, { ingredient_id: null, name: i.name, category: i.category, quantity: null, unit: null }, existing);
      }
      setToegevoegd((ids) => [...ids, m.recipe_id]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card action-card">
      <strong><Utensils size={16} /> {t('Dit kun je maken')}</strong>
      <ul className="plain match-list">
        {action.matches.map((m) => (
          <li key={m.recipe_id}>
            <Link to={`/recepten/${m.recipe_id}`}>{m.title}</Link>
            <span className="muted small">{t('Je hebt: {lijst}', { lijst: m.matched.join(', ') })}</span>
            {m.missing.length ? (
              <span className="muted small">{t('Mist: {lijst}', { lijst: m.missing.map((i) => i.name).join(', ') })}</span>
            ) : (
              <span className="small done-label"><Check size={14} /> {t('Je hebt alles')}</span>
            )}
            {m.missing.length > 0 && (toegevoegd.includes(m.recipe_id)
              ? <span className="done-label small"><Check size={14} /> {t('Staat op de lijst')}</span>
              : <button className="link small" disabled={busy} onClick={() => opLijst(m)}><ShoppingCart size={13} /> {t('Wat mist op de lijst')}</button>)}
          </li>
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** Kies een van de Pexels-foto's; de link komt meteen bij het recept. */
function ImageCard({ action, done, onDone }: { action: Extract<ChatAction, { type: 'recipe_image' }>; done: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<string>) {
    setBusy(key);
    setError(null);
    try {
      setChosen(await fn());
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card action-card">
      <strong><ImageIcon size={16} /> {t('Plaatje voor {titel}', { titel: action.title })}</strong>
      {chosen && <img className="image-chosen" src={chosen} alt="" />}
      {action.photos.length > 0 ? (
        <>
          <div className="photo-pick">
            {action.photos.map((p) => (
              <button
                key={p.url}
                type="button"
                className={`photo-option${chosen === p.url ? ' chosen' : ''}`}
                disabled={busy != null}
                aria-label={t('Kies deze foto')}
                onClick={() => run(p.url, async () => {
                  await setRecipeImage(action.recipe_id, p.url, `${p.photographer} / Pexels`);
                  return p.url;
                })}
              >
                <img src={p.thumb} alt={p.alt} loading="lazy" />
                <span className="photo-credit">{busy === p.url ? '…' : p.photographer}</span>
              </button>
            ))}
          </div>
          <span className="muted small">
            {t('Tik op een foto om hem bij het recept te zetten.')} {t("Foto's van")} <a href="https://www.pexels.com" target="_blank" rel="noreferrer">Pexels</a>
          </span>
        </>
      ) : (
        <span className="muted small">{t('Geen passende foto gevonden.')}</span>
      )}
      {done && <><span className="done-label"><Check size={16} /> {t('Bij het recept gezet')}</span> <Link to={`/recepten/${action.recipe_id}`} className="small">{t('Bekijk recept')}</Link></>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function ActionCard({ action, done, onDone }: { action: ChatAction; done: boolean; onDone: () => void }) {
  const householdId = useHouseholdId();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const doneLabel = <span className="done-label"><Check size={16} /> {t('Gedaan')}</span>;

  if (action.type === 'recipe_image') return <ImageCard action={action} done={done} onDone={onDone} />;

  if (action.type === 'open_page') {
    return (
      <Link className="button action-btn" to={pagePath(action)} onClick={onDone}>
        {action.label || t('Openen')}
      </Link>
    );
  }

  if (action.type === 'week_menu') {
    return (
      <div className="card action-card">
        <strong><CalendarPlus size={16} /> {t('Voorstel weekmenu')}</strong>
        <ul className="plain action-list">
          {action.days.map((d) => (
            <li key={d.date + d.recipe_id}><span className="muted">{dayLabel(d.date)}</span> {d.title} <span className="muted small">({d.servings} p.)</span></li>
          ))}
        </ul>
        {done ? (
          <>{doneLabel} <Link to="/weekmenu" className="small">{t('Bekijk weekmenu')}</Link></>
        ) : (
          <button className="primary" disabled={busy} onClick={() => run(async () => {
            for (const d of action.days) await addMeal(householdId, d.date, d.recipe_id, d.servings);
          })}>{t('Zet in weekmenu')}</button>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  if (action.type === 'draft') {
    const r = action.draft;
    return (
      <div className="card action-card">
        <strong><Utensils size={16} /> {r.title || t('Recept')}</strong>
        <span className="muted small">
          {plural(r.ingredients.length, '{n} ingrediënt', '{n} ingrediënten')} · {plural(r.steps.length, '{n} stap', '{n} stappen')}
        </span>
        {done && doneLabel}
        <button className={done ? '' : 'primary'} onClick={() => { onDone(); navigate('/recepten/nieuw', { state: { draft: r } }); }}>
          {t('Bekijken en opslaan')}
        </button>
      </div>
    );
  }

  if (action.type === 'recipe') {
    const r = action.recipe;
    return (
      <div className="card action-card">
        <strong><Utensils size={16} /> {r.title}</strong>
        {r.description && <span className="muted small">{r.description}</span>}
        <span className="muted small">
          {plural(r.ingredients.length, '{n} ingrediënt', '{n} ingrediënten')} · {plural(r.steps.length, '{n} stap', '{n} stappen')}
          {r.prep_minutes ? ` · ${r.prep_minutes} min` : ''}
        </span>
        {done && doneLabel}
        <button className={done ? '' : 'primary'} onClick={() => { onDone(); navigate('/recepten/nieuw', { state: { draft: toDraft(r) } }); }}>
          {t('Bekijken en opslaan')}
        </button>
      </div>
    );
  }

  if (action.type === 'recipe_matches') return <MatchCard action={action} />;
  if (action.type === 'offers') return <OffersCard action={action} />;

  return (
    <div className="card action-card">
      <strong><ShoppingCart size={16} /> {t('Voor de boodschappenlijst')}</strong>
      <ul className="plain action-list">
        {action.items.map((i, n) => (
          <li key={n}>{i.quantity != null ? `${i.quantity} ${i.unit} ` : ''}{i.name}</li>
        ))}
      </ul>
      {done ? (
        <>{doneLabel} <Link to="/boodschappen" className="small">{t('Bekijk lijst')}</Link></>
      ) : (
        <button className="primary" disabled={busy} onClick={() => run(async () => {
          const existing = await listShopping();
          for (const i of action.items) {
            await addShoppingItem(householdId, { ingredient_id: null, name: i.name, category: i.category, quantity: i.quantity, unit: i.unit || null }, existing);
          }
        })}>{t('Op de boodschappenlijst')}</button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
