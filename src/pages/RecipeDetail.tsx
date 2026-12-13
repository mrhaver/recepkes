import { RecipeDetailSkeleton } from '../components/Loading';
import { shareText } from '../lib/share';
import { useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarPlus, ChevronLeft, Link2Off, Pencil, Share2, ShoppingCart, Sun, Trash2 } from 'lucide-react';
import Stepper from '../components/Stepper';
import {
  addMeal,
  addRecipeToShopping,
  deleteRecipe,
  disableSharing,
  enableSharing,
  getRecipe,
  shareUrl,
} from '../lib/api';
import { useHouseholdId } from '../lib/auth';
import { toISODate } from '../lib/dates';
import { formatAmount, scaleQuantity } from '../lib/quantity';
import { useAsync } from '../lib/useAsync';
import { t } from '../i18n';
import { useSchermAan } from '../lib/schermAan';
import { creditText } from '../lib/credit';

export default function RecipeDetail() {
  const { id } = useParams();
  const householdId = useHouseholdId();
  const navigate = useNavigate();
  const { data: recipe, error, setData } = useAsync(() => getRecipe(id!), [id]);
  const [servings, setServings] = useState<number | null>(null);
  const [planDay, setPlanDay] = useState(toISODate(new Date()));
  const [toast, setToast] = useState<string | null>(null);
  // Tijdens het koken mag het scherm niet uitgaan (handen vol, telefoon op het aanrecht)
  const schermAan = useSchermAan(Boolean(recipe));

  if (error) return <main className="page"><p className="error">{error}</p></main>;
  if (!recipe) return <RecipeDetailSkeleton />;

  const people = servings ?? recipe.servings;
  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2500);
  };

  async function share() {
    const token = recipe!.share_token ?? (await enableSharing(recipe!.id));
    setData({ ...recipe!, share_token: token });
    const url = shareUrl(token);
    const text = shareText(recipe!);
    if (navigator.share) await navigator.share({ title: recipe!.title, text, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      flash(t('Link gekopieerd'));
    }
  }

  async function stopSharing() {
    await disableSharing(recipe!.id);
    setData({ ...recipe!, share_token: null });
    flash(t('Deellink uitgezet'));
  }

  return (
    <main className="page">
      <header className="row between">
        <button className="link" onClick={() => navigate(-1)}><ChevronLeft size={20} /> {t('Terug')}</button>
        <Link to={`/recepten/${recipe.id}/bewerken`} className="button"><Pencil size={16} /> {t('Bewerken')}</Link>
      </header>
      {recipe.image_url && <img className="hero-img" src={recipe.image_url} alt="" />}
      {recipe.image_url && recipe.image_credit && (
        <p className="image-credit muted small">
          {creditText(recipe.image_credit)}
        </p>
      )}
      <h1>{recipe.title}</h1>
      {recipe.description && <p>{recipe.description}</p>}
      <p className="muted small">
        {recipe.prep_minutes ? `${t('{n} min', { n: recipe.prep_minutes })} · ` : ''}
        {recipe.tags.join(', ')}
        {recipe.source ? ` · ${t('Bron: {source}', { source: recipe.source })}` : ''}
      </p>

      <section style={{ '--i': 0 } as CSSProperties} className="stagger card">
        <div className="row between">
          <h2>{t('Ingrediënten')}</h2>
          <Stepper value={people} onChange={setServings} />
        </div>
        <ul className="ingredients">
          {recipe.recipe_ingredients?.map((ri) => (
            <li key={ri.id}>
              <span className={servings != null ? 'amount bump' : 'amount'} key={people}>{formatAmount(scaleQuantity(ri.quantity, recipe.servings, people), ri.unit)}</span>
              <span>
                {ri.ingredient?.name}
                {ri.note && <span className="muted">, {ri.note}</span>}
              </span>
            </li>
          ))}
        </ul>
        <button
          className="primary full"
          onClick={async () => {
            await addRecipeToShopping(householdId, recipe, people);
            flash(t('Op de boodschappenlijst gezet'));
          }}
        >
          <ShoppingCart size={18} /> {t('Op boodschappenlijst ({n} pers.)', { n: people })}
        </button>
      </section>

      <section style={{ '--i': 1 } as CSSProperties} className="stagger card">
        <h2>{t('Bereiding')}</h2>
        {schermAan && (
          <p className="muted small scherm-aan"><Sun size={14} /> {t('Je scherm blijft aan zolang je dit recept open hebt.')}</p>
        )}
        <ol className="steps">
          {recipe.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </section>

      <section style={{ '--i': 2 } as CSSProperties} className="stagger card stack">
        <h2>{t('Inplannen')}</h2>
        <div className="row plan-row">
          <input type="date" className="grow" value={planDay} onChange={(e) => setPlanDay(e.target.value)} aria-label={t('Datum')} />
          <button
            onClick={async () => {
              await addMeal(householdId, planDay, recipe.id, people);
              flash(t('Toegevoegd aan weekmenu'));
            }}
          >
            <CalendarPlus size={18} /> {t('Plan in')}
          </button>
        </div>
      </section>

      <section style={{ '--i': 3 } as CSSProperties} className="stagger card stack">
        <h2>{t('Delen')}</h2>
        <button onClick={share}><Share2 size={18} /> {t('Deel recept via link')}</button>
        {recipe.share_token && (
          <>
            <p className="muted small break">{shareUrl(recipe.share_token)}</p>
            <button className="link" onClick={stopSharing}><Link2Off size={16} /> {t('Deellink uitzetten')}</button>
          </>
        )}
      </section>

      <button
        className="danger full"
        onClick={async () => {
          if (confirm(t('"{name}" verwijderen?', { name: recipe.title }))) {
            await deleteRecipe(recipe.id);
            navigate('/recepten', { replace: true });
          }
        }}
      >
        <Trash2 size={18} /> {t('Recept verwijderen')}
      </button>
      {toast && <div className="toast" key={toast}>{toast}</div>}
    </main>
  );
}
