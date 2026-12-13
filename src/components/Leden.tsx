import { useState } from 'react';
import { ShieldCheck, ShieldOff, UserMinus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAsync } from '../lib/useAsync';
import type { Member } from '../lib/types';
import { t } from '../i18n';

/** Foutcodes uit household_set_role / household_remove_member in de taal van de app. */
function melding(message: string): string {
  if (message.includes('LAATSTE_BEHEERDER')) return t('De laatste beheerder kun je niet weghalen. Maak eerst iemand anders beheerder.');
  if (message.includes('GEEN_BEHEERDER')) return t('Alleen een beheerder van het huishouden kan dit.');
  return message;
}

/** Leden van het huishouden. Een beheerder kan anderen beheerder maken of uit het huishouden halen. */
export function Leden({ mijnId }: { mijnId?: string }) {
  const { data: leden, reload } = useAsync<Member[]>(async () => {
    const { data, error } = await supabase.from('household_members').select('user_id,display_name,role').order('joined_at');
    if (error) throw error;
    return data as Member[];
  });
  const [fout, setFout] = useState<string | null>(null);
  const ikBeheer = leden?.some((m) => m.user_id === mijnId && m.role === 'beheerder') ?? false;
  const beheerders = leden?.filter((m) => m.role === 'beheerder').length ?? 0;

  async function doe(rpc: string, args: Record<string, string>) {
    setFout(null);
    const { error } = await supabase.rpc(rpc, args);
    if (error) setFout(melding(error.message));
    await reload();
  }

  return (
    <>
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
      {ikBeheer && <p className="muted small">{t('Je bent beheerder: met het schildje maak je iemand beheerder (of niet meer), met het poppetje haal je iemand uit het huishouden.')}</p>}
      {fout && <p className="small" role="alert">{fout}</p>}
    </>
  );
}
