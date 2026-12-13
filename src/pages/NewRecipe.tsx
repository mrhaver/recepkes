import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ClipboardPaste, Link, ScanText } from 'lucide-react';
import { importers, type RecipeDraft, type RecipeImporter } from '../import';
import RecipeForm from '../components/RecipeForm';
import { getAiQuota } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { cleanUrlInput } from '../import/url';
import { t } from '../i18n';

/** Kies hoe je een recept toevoegt: van foto, van link of zelf invoeren. */
export default function NewRecipe() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const via = params.get('via'); // vanuit de chat: link, foto of zelf
  // Een recept dat Chef voorstelde komt mee als state
  const [draft, setDraft] = useState<RecipeDraft | null>(() => (location.state as { draft?: RecipeDraft } | null)?.draft ?? null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ fraction: number; label: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pending = useRef<RecipeImporter | null>(null);
  const { data: quota } = useAsync(getAiQuota);
  const [urlMode, setUrlMode] = useState<RecipeImporter | null>(() => (via === 'link' ? importers.find((i) => i.input === 'url') ?? null : null));
  const [url, setUrl] = useState(() => params.get('url') ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);

  async function start(imp: RecipeImporter, input?: File[] | string) {
    setError(null);
    setUrlError(null);
    try {
      if (imp.input !== 'none') setProgress({ fraction: 0, label: t('Voorbereiden…') });
      const d = await imp.run(input, (fraction, label) => setProgress({ fraction, label }));
      setDraft(d);
    } catch (e) {
      if (imp.input === 'url') setUrlError((e as Error).message);
      else setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  useEffect(() => {
    if (via === 'zelf' && !draft) {
      const manual = importers.find((i) => i.input === 'none');
      if (manual) start(manual);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [via]);

  function choose(imp: RecipeImporter) {
    if (op(imp)) return;
    if (imp.input === 'image') {
      pending.current = imp;
      fileInput.current?.click();
    } else if (imp.input === 'url') {
      setUrlMode(imp);
      setError(null);
    } else start(imp);
  }

  function submitUrl(e: FormEvent) {
    e.preventDefault();
    if (!urlMode) return;
    try {
      setUrl(cleanUrlInput(url));
    } catch (err) {
      setUrlError((err as Error).message);
      return;
    }
    start(urlMode, url);
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setUrlError(null);
      }
    } catch {
      setUrlError(t('Plakken lukt niet automatisch. Houd het veld ingedrukt en kies Plakken.'));
    }
  }

  const week = quota?.period === 'week';
  const quotaText = (limit: number | null | undefined, remaining: number | null | undefined, kind: 'photo' | 'url') =>
    limit == null
      ? kind === 'photo' ? t('Onbeperkt AI-foto’s') : t('Onbeperkt AI-links')
      : remaining
        ? week
          ? kind === 'photo' ? t('Nog {n} van {limit} AI-foto’s deze week', { n: remaining, limit }) : t('Nog {n} van {limit} AI-links deze week', { n: remaining, limit })
          : kind === 'photo' ? t('Nog {n} van {limit} AI-foto’s vandaag', { n: remaining, limit }) : t('Nog {n} van {limit} AI-links vandaag', { n: remaining, limit })
        : week
          ? kind === 'photo' ? t('AI-limiet voor foto’s bereikt voor deze week') : t('AI-limiet voor links bereikt voor deze week')
          : kind === 'photo' ? t('AI-limiet voor foto’s bereikt voor vandaag') : t('AI-limiet voor links bereikt voor vandaag');

  // Limiet op: foto en link kunnen niet (later: knop naar abonnementen)
  const op = (imp: RecipeImporter) =>
    !!quota &&
    ((imp.input === 'image' && quota.limit != null && !quota.remaining) ||
      (imp.input === 'url' && 'url_limit' in quota && quota.url_limit != null && !quota.url_remaining));
  useEffect(() => {
    if (urlMode && op(urlMode) && !progress) setUrlMode(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quota, urlMode]);

  if (draft) return <RecipeForm initial={draft} recipeId={null} onSaved={(id) => navigate(`/recepten/${id}`, { replace: true })} />;

  return (
    <main className="page">
      <header className="row between">
        <button className="link" onClick={() => navigate(-1)}>
          <ChevronLeft size={20} /> {t('Terug')}
        </button>
      </header>
      <h1>{t('Nieuw recept')}</h1>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length && pending.current) start(pending.current, files);
        }}
      />

      {progress ? (
        <section className="card stack scan-progress" aria-live="polite">
          <ScanText size={36} className="scan-icon" />
          <strong>{progress.label}</strong>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
            <div style={{ width: `${Math.max(4, progress.fraction * 100)}%` }} />
          </div>
          <span className="muted small">{urlMode ? t('Dit duurt meestal 5 tot 15 seconden.') : t('De foto wordt alleen gelezen, niet bewaard.')}</span>
        </section>
      ) : urlMode ? (
        <form className="card stack url-form" onSubmit={submitUrl} noValidate>
          <label htmlFor="recipe-url" className="row" style={{ gap: 8 }}>
            <Link size={20} /> <strong>{t('Link naar het recept')}</strong>
          </label>
          <div className="row">
            <input
              id="recipe-url"
              className="grow"
              type="url"
              inputMode="url"
              autoFocus
              autoComplete="off"
              placeholder={t('https://… of instagram.com/p/…')}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setUrlError(null);
              }}
              aria-invalid={Boolean(urlError)}
              aria-describedby="url-help"
            />
            {'clipboard' in navigator && 'readText' in navigator.clipboard && (
              <button type="button" className="icon" onClick={paste} aria-label={t('Plakken')}>
                <ClipboardPaste size={20} />
              </button>
            )}
          </div>
          {urlError && <p className="error" role="alert">{urlError}</p>}
          <span id="url-help" className="muted small">
            {t('Werkt met de meeste receptensites en openbare Instagram-berichten (recept in het onderschrift).')}
            {quota && <> <span className="quota">{quotaText(quota.url_limit, quota.url_remaining, 'url')}</span></>}
          </span>
          <div className="row between">
            <button type="button" className="link" onClick={() => { setUrlMode(null); setUrlError(null); }}>{t('Andere manier')}</button>
            <button className="primary" disabled={!url.trim()}>{t('Ophalen')}</button>
          </div>
        </form>
      ) : (
        <div className="stack">
          {importers.map((imp, idx) => (
            <button key={imp.id} className="card option stagger" style={{ '--i': idx } as CSSProperties} onClick={() => choose(imp)} disabled={op(imp)}>
              <imp.icon className="big" size={32} />
              <span>
                <strong>{imp.label}</strong>
                <br />
                <span className="muted small">{imp.description}</span>
                {imp.id === 'photo' && quota && (
                  <>
                    <br />
                    <span className="quota small">
                      {quotaText(quota.limit, quota.remaining, 'photo')}
                    </span>
                  </>
                )}
                {imp.id === 'url' && quota && 'url_limit' in quota && (
                  <>
                    <br />
                    <span className="quota small">{quotaText(quota.url_limit, quota.url_remaining, 'url')}</span>
                  </>
                )}
              </span>
            </button>
          ))}
          <p className="muted small">
            {t("Tip voor foto's: leg het boek plat, fotografeer recht van boven met goed licht. Staat het recept op twee pagina's? Kies dan beide foto's tegelijk.")}
          </p>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  );
}
