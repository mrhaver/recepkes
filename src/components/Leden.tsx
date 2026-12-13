import { useState } from 'react';
import { Check, ShieldCheck, ShieldOff, UserMinus, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAsync } from '../lib/useAsync';
import type { Member } from '../lib/types';
import { t } from '../i18n';

/** Foutcodes uit household_set_role / household_remove_member in de taal van de app. */
function melding(message: string): string {
  if (message.includes('LAATSTE_BEHEERDER')) return t('De laatste beheerder kun je niet weghalen. Maak eerst iemand anders beheerder.');
  if (message.includes('OVERSTAP_LUKT_NIET')) return t('Toelaten lukt nu niet: in het huishouden waar diegene nu in zit loopt nog iets (bv. een betaald abonnement). Vraag het later nog eens.');
  if (message.includes('GEEN_AANVRAAG')) return t('Deze aanvraag is er niet meer.');
  if (message.includes('GEEN_BEHEERDER')) return t('Alleen een beheerder van het huishouden kan dit.');
  return message;
}

type Toegang = 'open' | 'goedkeuren';
interface Aanvraag {
  user_id: string;
  display_name: string;
  switching: boolean;
}

/**
 * Leden van het huishouden. Een beheerder kan anderen beheerder maken of uit het huishouden halen, instellen of
 * nieuwe leden eerst goedgekeurd moeten worden, en aanvragen toelaten of weigeren.
 */
export function Leden({ mijnId }: { mijnId?: string }) {
  const { data: leden, reload } = useAsync<Member[]>(async () => {
    const { data, error } = await supabase.from('household_members').select('user_id,display_name,role').order('joined_at');
    if (error) throw error;
    return data as Member[];
  });
  const [fout, setFout] = useState<string | null>(null);
  const ikBeheer = leden?.some((m) => m.user_id === mijnId && m.role === 'beheerder') ?? false;
  // Toegang en aanvragen (alleen beheerders zien aanvragen; lukt het laden niet, dan tonen we het gewoon niet)
  const { data: toegang, reload: reloadToegang } = useAsync<Toegang | null>(async () => {
    const { data, error } = await supabase.from('households').select('toegang').maybeSingle();
    return error ? null : ((data?.toegang as Toegang | undefined) ?? null);
  });
  const { data: aanvragen, reload: reloadAanvragen } = useAsync<Aanvraag[]>(async () => {
    const { data, error } = await supabase.rpc('household_requests');
    return error ? [] : ((data as Aanvraag[]) ?? []);
  });
  const beheerders = leden?.filter((m) => m.role === 'beheerder').length ?? 0;

  async function doe(rpc: string, args: Record<string, string | boolean>) {
    setFout(null);
    const { error } = await supabase.rpc(rpc, args);
    if (error) setFout(melding(error.message));
    await Promise.all([reload(), reloadAanvragen()]);
  }

  async function zetToegang(goedkeuren: boolean) {
    setFout(null);
    const { error } = await supabase.rpc('household_set_access', { p_toegang: goedkeuren ? 'goedkeuren' : 'open' });
    if (error) setFout(melding(error.message));
    await reloadToegang();
  }

  return (
    <>
      {ikBeheer && aanvragen && aanvragen.length > 0 && (
        <div className="aanvragen">
          <h3>{t('Vraagt om toegang')}</h3>
          <ul className="leden">
            {aanvragen.map((a) => (
              <li key={a.user_id}>
                <span className="lid-naam">
                  {a.display_name || t('Naamloos')}
                  {a.switching && <span className="muted small">{t('(stapt over uit een ander huishouden)')}</span>}
                </span>
                <span className="lid-acties">
                  <button className="icon" title={t('Toelaten')} aria-label={t('{naam} toelaten', { naam: a.display_name })}
                    onClick={() => doe('household_decide_request', { p_user: a.user_id, p_accept: true })}>
                    <Check size={18} />
                  </button>
                  <button className="icon danger" title={t('Weigeren')} aria-label={t('{naam} weigeren', { naam: a.display_name })}
                    onClick={() => confirm(t('Aanvraag van {naam} weigeren?', { naam: a.display_name })) &&
                      doe('household_decide_request', { p_user: a.user_id, p_accept: false })}>
                    <X size={18} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="leden">
        {leden?.map((m) => {
          const naam = m.display_name || t('Naamloos');
          const zelf = m.user_id === mijnId;
          const beheerder = m.role === 'beheerder';
          return (
            <li key={m.user_id}>
              <span className="lid-naam">
                {naam} {zelf && <span className="muted">{t('(jij)')}</span>}
                {beheerder && <span className="badge">{t('beheerder')}</span>}
              </span>
              {ikBeheer && (
                <span className="lid-acties">
                  {beheerder ? (
                    // Jezelf of een andere beheerder terugzetten kan, zolang er een beheerder overblijft
                    beheerders > 1 && (
                      <button className="icon" title={t('Geen beheerder meer')} aria-label={t('{naam} geen beheerder meer', { naam })}
                        onClick={() => doe('household_set_role', { p_user: m.user_id, p_role: 'lid' })}>
                        <ShieldOff size={18} />
                      </button>
                    )
                  ) : (
                    <button className="icon" title={t('Beheerder maken')} aria-label={t('{naam} beheerder maken', { naam })}
                      onClick={() => doe('household_set_role', { p_user: m.user_id, p_role: 'beheerder' })}>
                      <ShieldCheck size={18} />
                    </button>
                  )}
                  {!zelf && (
                    <button className="icon danger" title={t('Uit het huishouden halen')} aria-label={t('{naam} uit het huishouden halen', { naam })}
                      onClick={() => confirm(t('{naam} uit het huishouden halen? Die ziet dan jullie recepten, boodschappen en weekmenu niet meer.', { naam })) &&
                        doe('household_remove_member', { p_user: m.user_id })}>
                      <UserMinus size={18} />
                    </button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {ikBeheer && toegang && (
        <label className="row check-row toegang-keuze">
          <input type="checkbox" checked={toegang === 'goedkeuren'} onChange={(e) => zetToegang(e.target.checked)} />
          <span className="check-label">
            {t('Nieuwe leden eerst goedkeuren')}
            <span className="muted small block">
              {toegang === 'goedkeuren'
                ? t('Wie de code gebruikt, vraagt eerst toegang. Elke beheerder kan die geven.')
                : t('Nu mag iedereen met de code meteen meedoen.')}
            </span>
          </span>
        </label>
      )}
      {ikBeheer && <p className="muted small">{t('Je bent beheerder: met het schildje maak je iemand beheerder (of niet meer), met het poppetje haal je iemand uit het huishouden.')}</p>}
      {fout && <p className="small" role="alert">{fout}</p>}
    </>
  );
}
