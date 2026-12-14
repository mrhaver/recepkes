import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Lock, Plus, Search, Star } from 'lucide-react';
import { toonCijfer } from '../components/Beoordeling';
import { listRecipes } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import type { Recipe } from '../lib/types';
import { plural, t } from '../i18n';
import { RecipeListSkeleton } from '../components/Loading';

function haystack(r: Recipe): string {
  return [r.title, r.description ?? '', ...r.tags, ...(r.recipe_ingredients ?? []).map((ri) => ri.ingredient?.name ?? '')]
    .join(' ')
    .toLowerCase();
}

export default function Recipes() {
  const { data: recipes, error, loading } = useAsync(listRecipes);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);

  const opSlot = (recipes ?? []).filter((r) => r.op_slot).length;
  const tags = useMemo(() => [...new Set((recipes ?? []).flatMap((r) => r.tags))].sort(), [recipes]);

  const filtered = useMemo(() => {
    // Alle zoekwoorden moeten voorkomen, bv. "kip paprika" = recepten met kip én paprika
    const terms = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
    return (recipes ?? []).filter((r) => {
      if (tag && !r.tags.includes(tag)) return false;
      const h = haystack(r);
      return terms.every((term) => h.includes(term));
    });
  }, [recipes, query, tag]);

  return (
    <main className="page">
      <header className="row between">
        <h1>{t('Recepten')}</h1>
        <Link className="button primary" to="/recepten/nieuw"><Plus size={18} /> {t('Nieuw')}</Link>
      </header>
      <div className="search-wrap">
      <Search size={18} />
      <input
        type="search"
        className="search"
        placeholder={t('Zoek op naam of ingrediënt, bv. kip paprika')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      </div>
      {tags.length > 0 && (
        <div className="chips">
          {tags.map((tg) => (
            <button key={tg} className={`chip ${tag === tg ? 'active' : ''}`} onClick={() => setTag(tag === tg ? null : tg)}>
              {tg}
            </button>
          ))}
        </div>
      )}
      {opSlot > 0 && (
        <p className="notice">
          <Lock size={14} /> {plural(opSlot, '{n} recept zit op slot met je huidige abonnement. Je oudste recepten blijven open.', '{n} recepten zitten op slot met je huidige abonnement. Je oudste recepten blijven open.')}{' '}
          <Link to="/abonnement">{t('Bekijk abonnementen')}</Link>
        </p>
      )}
      {loading && (
        <RecipeListSkeleton />
      )}
      {error && <p className="error">{error}</p>}
      {!loading && recipes?.length === 0 && (
        <div className="empty">
          <p>{t('Nog geen recepten.')}</p>
          <Link className="button primary" to="/recepten/nieuw"><Plus size={18} /> {t('Voeg je eerste recept toe')}</Link>
        </div>
      )}
      <ul className="recipe-list">
        {filtered.map((r, idx) => (
          <li key={r.id} className="stagger" style={{ '--i': idx } as CSSProperties}>
            <Link to={`/recepten/${r.id}`} className={`recipe-card${r.op_slot ? ' op-slot' : ''}`}>
              {r.image_url ? <img src={r.image_url} alt="" loading="lazy" /> : <div className="thumb"><ChefHat size={28} /></div>}
              <div>
                <strong>{r.op_slot && <Lock size={14} aria-label={t('Op slot')} />} {r.title}</strong>
                <span className="muted small">
                  {t('{n} pers.', { n: r.servings })}{r.prep_minutes ? ` · ${t('{n} min', { n: r.prep_minutes })}` : ''}
                  {r.tags.length ? ` · ${r.tags.join(', ')}` : ''}
                  {r.cijfer != null && <> · <span className="cijfer-label" aria-label={t('Cijfer {n}', { n: toonCijfer(r.cijfer) })}><Star size={12} fill="currentColor" /> {toonCijfer(r.cijfer)}</span></>}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {recipes && recipes.length > 0 && filtered.length === 0 && <p className="muted">{t('Geen recepten gevonden.')}</p>}
    </main>
  );
}
