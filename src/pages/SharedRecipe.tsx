import { RecipeDetailSkeleton } from '../components/Loading';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookmarkPlus, Copy } from 'lucide-react';
import Stepper from '../components/Stepper';
import { gedeeldeBeoordeling, getSharedRecipe, importSharedRecipe } from '../lib/api';
import { Beoordeling } from '../components/Beoordeling';
import { useAuth } from '../lib/auth';
import { formatAmount, scaleQuantity } from '../lib/quantity';
import { Stap } from '../components/Stap';
import { useAsync } from '../lib/useAsync';
import { isIOS, isStandalone } from '../lib/install';
import { shareUrl } from '../lib/links';
import { t } from '../i18n';

export default function SharedRecipe() {
  const { token } = useParams();
  const { session, household } = useAuth();
  const navigate = useNavigate();
  const { data: recipe, error, loading } = useAsync(() => getSharedRecipe(token!), [token]);
  const [servings, setServings] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (loading) return <RecipeDetailSkeleton />;
  if (error || !recipe)
    return (
      <main className="page center">
        <p>{t('Dit recept is niet (meer) gedeeld.')}</p>
        <Link to="/">{t('Naar Recepkes')}</Link>
      </main>
    );

  const base = recipe.servings ?? 4;
  const people = servings ?? base;

  async function save() {
    try {
      const id = await importSharedRecipe(token!);
      navigate(`/recepten/${id}`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <main className="page">
      <OpenInApp token={token!} />
      <p className="muted small">{t('Gedeeld via Recepkes')}</p>
      {recipe.image_url && <img className="hero-img" src={recipe.image_url} alt="" />}
      <h1>{recipe.title}</h1>
      {recipe.description && <p>{recipe.description}</p>}
      <section className="card">
        <div className="row between">
          <h2>{t('Ingrediënten')}</h2>
          <Stepper value={people} onChange={setServings} />
        </div>
        <ul className="ingredients">
          {recipe.ingredients.map((ri, i) => (
            <li key={i}>
              <span className="amount">{formatAmount(scaleQuantity(ri.quantity, base, people), ri.unit)}</span>
              <span>
                {ri.name}
                {ri.note && <span className="muted">, {ri.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>{t('Bereiding')}</h2>
        <ol className="steps">
          {recipe.steps.map((s, i) => <li key={i}><Stap tekst={s} van={base} naar={people} /></li>)}
        </ol>
      </section>
      {session && <Beoordeling haal={() => gedeeldeBeoordeling(token!)} zet={(c) => gedeeldeBeoordeling(token!, c)} />}
      {session && household ? (
        <button className="primary full" onClick={save}><BookmarkPlus size={18} /> {t('Bewaar in mijn recepten')}</button>
      ) : (
        <Link className="button primary full" to="/">{t('Log in om dit recept te bewaren')}</Link>
      )}
      {msg && <p className="error">{msg}</p>}
    </main>
  );
}

/**
 * iPhone opent links altijd in Safari, ook als Recepkes op het beginscherm staat (Apple staat niet toe
 * dat een web-app links afvangt). Daarom: link kopiëren en in de app bij Chefke plakken.
 */
function OpenInApp({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  if (!isIOS() || isStandalone()) return null;
  async function copy() {
    await navigator.clipboard?.writeText(shareUrl(token)).catch(() => {});
    setCopied(true);
  }
  return (
    <section className="card stack open-in-app">
      <p><strong>{t('Staat Recepkes op je beginscherm?')}</strong></p>
      <p className="muted small">
        {copied
          ? t('Link gekopieerd. Open nu Recepkes op je beginscherm en plak de link bij Chefke.')
          : t('Kopieer de link en plak hem in de app bij Chefke, dan opent het recept daar.')}
      </p>
      {!copied && <button onClick={copy}><Copy size={18} /> {t('Kopieer link voor de app')}</button>}
    </section>
  );
}
