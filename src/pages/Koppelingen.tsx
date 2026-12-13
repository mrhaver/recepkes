import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy, KeyRound, Mic, Share, Trash2 } from 'lucide-react';
import { useAsync } from '../lib/useAsync';
import { BOODSCHAP_URL, RECEPT_URL, createLinkToken, listLinkTokens, revokeLinkToken } from '../lib/koppelingen';
import { GroupedListSkeleton } from '../components/Loading';
import { t } from '../i18n';
import { isIOS } from '../lib/install';
import { getAiQuota } from '../lib/api';

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <div className="copy-field">
      <span className="field-label">{label}</span>
      <div className="copy-row">
        <code>{value}</code>
        <button type="button" className="small-btn" onClick={copy} aria-label={t('Kopiëren')}>
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t('Gekopieerd') : t('Kopiëren')}
        </button>
      </div>
    </div>
  );
}

export default function Koppelingen() {
  const { data: tokens, error, reload } = useAsync(listLinkTokens);
  const { data: quota } = useAsync(getAiQuota);
  const siriInPlan = quota?.siri !== false;
  const [name, setName] = useState('iPhone');
  const [busy, setBusy] = useState(false);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFout(null);
    try {
      setNewCode(await createLinkToken(name));
      reload();
    } catch (err) {
      setFout((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string, naam: string) {
    if (!confirm(t('Koppeling "{name}" intrekken? Opdrachten die deze code gebruiken werken dan niet meer.', { name: naam }))) return;
    try {
      await revokeLinkToken(id);
      reload();
    } catch (err) {
      setFout((err as Error).message);
    }
  }

  return (
    <main className="page">
      <Link to="/instellingen" className="back-link"><ArrowLeft size={18} /> {t('Meer')}</Link>
      <h1>{t('Koppelingen')}</h1>

      <section className="card stack">
        <h2 className="row"><Mic size={20} /> {t('Siri op je iPhone')}</h2>
        <p className="muted">
          {t('Zeg "Hé Siri, zet op Recepkes" en noem wat je nodig hebt, bijvoorbeeld "twee kilo patatten en melk". Het komt meteen op de boodschappenlijst van je huishouden.')}
        </p>
        {!isIOS() && <p className="muted small">{t('Een koppelcode maken kan alleen op je iPhone. Open Recepkes daar onder Meer → Koppelingen.')}</p>}
        {!siriInPlan && (
          <p className="notice">{t('Siri zit niet in het abonnement {plan}. Met Hulpkok (€1,50 per maand) of Chef-kok kan het wel.', { plan: quota!.plan_name })}</p>
        )}
        {!newCode && isIOS() && siriInPlan && (
          <form className="stack" onSubmit={create}>
            <label className="field">
              <span className="field-label">{t('Naam van de koppeling')}</span>
              <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required />
            </label>
            <button className="primary" disabled={busy}><KeyRound size={18} /> {t('Koppelcode maken')}</button>
          </form>
        )}
        {fout && <p className="error">{fout}</p>}
      </section>

      <section className="card stack">
        <h2 className="row"><Share size={20} /> {t('Recepten delen vanuit andere apps')}</h2>
        <p className="muted">
          {t('Zie je een recept op Instagram of een website? Tik op Delen en kies "Naar Recepkes". Het recept wordt ingelezen en staat meteen bij je recepten.')}
        </p>
        {isIOS() ? (
          <p className="muted small">{t('Op de iPhone gaat dit met een opdracht en een koppelcode. Maak hierboven een koppelcode: je krijgt dan ook de uitleg voor deze opdracht. Het inlezen door Chefke telt mee voor je daglimiet.')}</p>
        ) : (
          <p className="muted small">{t('Op Android staat Recepkes vanzelf in het deelmenu als de app op je beginscherm staat. Delen opent Nieuw recept en leest de link meteen in.')}</p>
        )}
      </section>

      {newCode && (
        <section className="card stack koppel-nieuw">
          <h3>{t('Je koppelcode')}</h3>
          <p className="muted small">{t('Je ziet deze code maar één keer. Iedereen met de code kan iets op jullie lijst zetten, dus deel hem niet.')}</p>
          <CopyField label={t('Code')} value={newCode} />
          <CopyField label={t('Adres (URL)')} value={BOODSCHAP_URL} />
          <h3>{t('Zo maak je de opdracht')}</h3>
          <ol className="install-steps">
            <li>{t('Open de app Opdrachten en tik op + voor een nieuwe opdracht.')}</li>
            <li>{t('Voeg de actie "Vraag om invoer" toe. Vraag: "Wat moet er op de lijst?"')}</li>
            <li>{t('Voeg "Haal inhoud van URL op" toe en plak het adres hierboven als URL.')}</li>
            <li>{t('Tik op de pijl bij die actie: zet Methode op POST en Hoofdtekst verzoek op JSON.')}</li>
            <li>{t('Voeg twee tekstvelden toe: "code" met je koppelcode, en "text" met de variabele "Gevraagde invoer".')}</li>
            <li>{t('Voeg "Toon resultaat" toe, zodat Siri vertelt wat er op de lijst is gezet.')}</li>
            <li>{t('Noem de opdracht "Zet op Recepkes". Klaar: zeg "Hé Siri, zet op Recepkes".')}</li>
          </ol>
          <h3>{t('Recepten delen: zo maak je de opdracht')}</h3>
          <CopyField label={t('Adres voor recepten (URL)')} value={RECEPT_URL} />
          <ol className="install-steps">
            <li>{t('Open de app Opdrachten en tik op + voor een nieuwe opdracht.')}</li>
            <li>{t('Tik bovenaan op de naam, kies "Info" en zet "Toon in deelmenu" aan.')}</li>
            <li>{t('Voeg "Haal inhoud van URL op" toe en plak het adres voor recepten als URL.')}</li>
            <li>{t('Tik op de pijl bij die actie: zet Methode op POST en Hoofdtekst verzoek op JSON.')}</li>
            <li>{t('Voeg twee tekstvelden toe: "code" met je koppelcode, en "url" met de variabele "Opdrachtinvoer" (wat je deelt).')}</li>
            <li>{t('Voeg "Toon melding" toe met de variabele "Inhoud van URL", zodat je ziet welk recept er is bewaard.')}</li>
            <li>{t('Noem de opdracht "Naar Recepkes". Deel nu een recept, bv. op Instagram: Delen, dan "Naar Recepkes".')}</li>
          </ol>
          <button onClick={() => setNewCode(null)}>{t('Klaar')}</button>
        </section>
      )}

      <section className="stack">
        <h3>{t('Jouw koppelingen')}</h3>
        {tokens == null && !error ? (
          <GroupedListSkeleton />
        ) : error ? (
          <p className="error">{error}</p>
        ) : tokens!.length === 0 ? (
          <p className="muted">{t('Nog geen koppelingen.')}</p>
        ) : (
          <ul className="list koppel-list">
            {tokens!.map((k) => (
              <li key={k.id} className="row between">
                <div>
                  <strong>{k.name}</strong>
                  <div className="muted small">
                    {k.last_used_at
                      ? t('Laatst gebruikt {date}', { date: new Date(k.last_used_at).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) })
                      : t('Nog niet gebruikt')}
                  </div>
                </div>
                <button className="link danger-link" onClick={() => revoke(k.id, k.name)} aria-label={t('Intrekken')}>
                  <Trash2 size={18} /> <span className="label-wide">{t('Intrekken')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
