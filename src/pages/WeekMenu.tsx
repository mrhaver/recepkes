import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ShoppingCart, X } from 'lucide-react';
import { addMeal, addRecipeToShopping, getRecipe, listMealPlan, listRecipes, removeMeal } from '../lib/api';
import { useHouseholdId } from '../lib/auth';
import { addDays, dayLabel, startOfWeek, toISODate } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { useAsync } from '../lib/useAsync';
import { t } from '../i18n';
import { MOMENTEN, STANDAARD_MOMENT, momentLabel, momentVolgorde, type Moment } from '../lib/momenten';

export default function WeekMenu() {
  const householdId = useHouseholdId();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const from = toISODate(days[0]);
  const to = toISODate(days[6]);
  const { data: meals, reload } = useAsync(() => listMealPlan(from, to), [from, to]);
  const { data: recipes } = useAsync(listRecipes);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dir, setDir] = useState<'next' | 'prev' | null>(null);
  const today = toISODate(new Date());
  // Per dag het gekozen moment voor het volgende recept (standaard diner)
  const [keuze, setKeuze] = useState<Record<string, Moment>>({});

  useEffect(() => {
    const ch = supabase
      .channel('meal_plan')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plan' }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [reload]);

  async function weekToShopping() {
    if (!meals?.length) return;
    setBusy(true);
    for (const m of meals) {
      const r = await getRecipe(m.recipe_id);
      await addRecipeToShopping(householdId, r, m.servings);
    }
    setBusy(false);
    setToast(t('Hele week op de boodschappenlijst gezet'));
    setTimeout(() => setToast(null), 2500);
  }

  return (
    <main className="page">
      <h1>{t('Weekmenu')}</h1>
      <div className="row between">
        <button onClick={() => { setDir('prev'); setWeekStart(addDays(weekStart, -7)); }}><ChevronLeft size={18} /> {t('Vorige')}</button>
        <strong>{t('Week {n}', { n: weekNumber(weekStart) })}</strong>
        <button onClick={() => { setDir('next'); setWeekStart(addDays(weekStart, 7)); }}>{t('Volgende')} <ChevronRight size={18} /></button>
      </div>

      <div key={from} className={dir ? `week-${dir}` : ''}>
      {days.map((d, idx) => {
        const iso = toISODate(d);
        const dayMeals = (meals ?? []).filter((m) => m.day === iso)
          .sort((a, b) => momentVolgorde(a.moment) - momentVolgorde(b.moment));
        const kies = keuze[iso] ?? STANDAARD_MOMENT;
        return (
          <section key={iso} style={{ '--i': idx } as CSSProperties} className={`card day ${dir ? '' : 'stagger'} ${iso === today ? 'today' : ''}`}>
            <h3>{dayLabel(d)}</h3>
            {dayMeals.map((m) => (
              <div key={m.id} className="row between meal">
                <span className={`moment-label moment-${m.moment ?? STANDAARD_MOMENT}`}>{momentLabel(m.moment)}</span>
                <Link to={`/recepten/${m.recipe_id}`}>
                  {m.recipe?.title} <span className="muted small">({t('{n} pers.', { n: m.servings })})</span>
                </Link>
                <button
                  className="icon"
                  aria-label={t('Verwijderen')}
                  onClick={async () => {
                    await removeMeal(m.id);
                    reload();
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            ))}
            <div className="row toevoegen-moment">
              <select
                className="moment-keuze"
                value={kies}
                onChange={(e) => setKeuze({ ...keuze, [iso]: e.target.value as Moment })}
                aria-label={t('Moment van de dag')}
              >
                {MOMENTEN.map((m) => <option key={m} value={m}>{momentLabel(m)}</option>)}
              </select>
              <select
                className="grow"
                value=""
                onChange={async (e) => {
                  const r = recipes?.find((x) => x.id === e.target.value);
                  if (!r) return;
                  await addMeal(householdId, iso, r.id, r.servings, kies);
                  reload();
                }}
                aria-label={t('Recept kiezen voor {moment}', { moment: momentLabel(kies).toLowerCase() })}
              >
                <option value="">{t('+ Recept kiezen…')}</option>
                {recipes?.filter((r) => !r.op_slot).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
          </section>
        );
      })}
      </div>

      <button className="primary full" disabled={busy || !meals?.length} onClick={weekToShopping}>
        <ShoppingCart size={18} /> {busy ? t('Bezig…') : t('Hele week op boodschappenlijst')}
      </button>
      {toast && <div className="toast" key={toast}>{toast}</div>}
    </main>
  );
}

function weekNumber(d: Date): number {
  const u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = u.getUTCDay() || 7;
  u.setUTCDate(u.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(u.getUTCFullYear(), 0, 1));
  return Math.ceil(((u.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
