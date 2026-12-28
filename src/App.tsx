import { LoadingScreen } from './components/Loading';
import { InstallBanner } from './components/Install';
import { HuishoudenBericht } from './components/HuishoudenBericht';
import { Rondleiding } from './components/Rondleiding';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { clearPendingInvite, pendingInvite } from './lib/invite';
import { Menu } from 'lucide-react';
import { useAuth } from './lib/auth';
import { isConfigured } from './lib/supabase';
import Login from './pages/Login';
import NewPassword from './pages/NewPassword';
import HouseholdSetup from './pages/HouseholdSetup';
import Recipes from './pages/Recipes';
import RecipeDetail from './pages/RecipeDetail';
import RecipeEdit from './pages/RecipeEdit';
import NewRecipe from './pages/NewRecipe';
import Ingredients from './pages/Ingredients';
import Shopping from './pages/Shopping';
import WeekMenu from './pages/WeekMenu';
import Settings from './pages/Settings';
import Uitgaven from './pages/Uitgaven';
import Wrapped from './pages/Wrapped';
import Afdelingen from './pages/Afdelingen';
import Nieuw from './pages/Nieuw';
import AanbiedingenInstellingen from './pages/AanbiedingenInstellingen';
import SharedRecipe from './pages/SharedRecipe';
import JoinInvite from './pages/JoinInvite';
import Admin from './pages/Admin';
import Chef from './pages/Chef';
import Koppelingen from './pages/Koppelingen';
import Subscription from './pages/Subscription';
import Kaarten from './pages/Kaarten';
import KaartDetail from './pages/KaartDetail';
import KaartForm from './pages/KaartForm';
import { useNav } from './lib/nav';
import { loadCatalog } from './lib/catalog';
import { t } from './i18n';
import { naarBoven } from './lib/scroll';
import { paginaBezocht } from './lib/analytics';

export default function App() {
  const { loading, session, household, recovery } = useAuth();

  if (!isConfigured) {
    return (
      <main className="page center">
        <h1>Recepkes</h1>
        <p>{t('Supabase is nog niet ingesteld. Zie de README voor de stappen (VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY).')}</p>
      </main>
    );
  }

  return (
    <>
    {session && !recovery && <HuishoudenBericht />}
    <Routes>
      {/* Gedeelde recepten zijn ook zonder account te bekijken */}
      <Route path="/gedeeld/:token" element={<SharedRecipe />} />
      <Route path="/meedoen/:code" element={<JoinInvite />} />
      <Route path="/meedoen" element={<JoinInvite />} />
      <Route
        path="*"
        element={
          loading ? (
            <LoadingScreen />
          ) : !session ? (
            <Login />
          ) : recovery ? (
            <NewPassword />
          ) : !household ? (
            <HouseholdSetup />
          ) : (
            <Shell />
          )
        }
      />
    </Routes>
    </>
  );
}

/** Dieper de app in = van rechts inschuiven, terug = van links, tab wisselen = vervagen */
function useTransitionClass(path: string): string {
  const prev = useRef(path);
  const cls = useRef('page-fade');
  if (prev.current !== path) {
    const depth = (p: string) => p.split('/').filter(Boolean).length;
    const sameSection = prev.current.split('/')[1] === path.split('/')[1];
    cls.current = !sameSection ? 'page-fade' : depth(path) > depth(prev.current) ? 'page-forward' : 'page-back';
    prev.current = path;
  }
  return cls.current;
}

/** Eén groen bolletje dat soepel naar het actieve tabblad schuift (links of rechts) in plaats van te verspringen. */
function useTabIndicator(pathname: string, count: number) {
  const ref = useRef<HTMLElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const place = () => {
      const active = bar.querySelector<HTMLElement>('a.active');
      bar.style.setProperty('--ind-x', `${active?.offsetLeft ?? 0}px`);
      bar.style.setProperty('--ind-w', `${active?.offsetWidth ?? 0}px`);
      bar.classList.toggle('has-active', Boolean(active));
    };
    if (first.current) {
      // eerste keer: zonder animatie op zijn plek zetten
      bar.classList.add('no-anim');
      place();
      requestAnimationFrame(() => bar.classList.remove('no-anim'));
      first.current = false;
    } else place();
    // Draaien (liggend <-> staand) of andere maat: opnieuw meten zodra de balk echt een nieuwe maat heeft.
    // Een resize-event komt op iPhone soms vóór de nieuwe layout, dan klopt de plek niet.
    const opnieuw = () => {
      bar.classList.add('no-anim');
      place();
      requestAnimationFrame(() => bar.classList.remove('no-anim'));
    };
    let breedte = bar.offsetWidth;
    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          // alleen bij een echte maatwissel (de eerste melding na observe() niet: die zou de schuif-animatie afkappen)
          if (bar.offsetWidth === breedte) return;
          breedte = bar.offsetWidth;
          opnieuw();
        })
      : null;
    ro?.observe(bar);
    window.addEventListener('resize', opnieuw);
    window.addEventListener('orientationchange', opnieuw);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', opnieuw);
      window.removeEventListener('orientationchange', opnieuw);
    };
  }, [pathname, count]);
  return ref;
}

function Shell() {
  const { pathname } = useLocation();
  const transition = useTransitionClass(pathname);
  const nav = useNav();
  const tabbar = useTabIndicator(pathname, nav.length);
  useEffect(() => {
    naarBoven();
    paginaBezocht(pathname);
  }, [pathname]);
  // Uitgenodigd terwijl je al in een huishouden zit (bv. ingelogd met een bestaand account): eerst laten kiezen
  const { household } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    const code = pendingInvite();
    if (!code) return;
    if (code === household?.invite_code) clearPendingInvite();
    else navigate(`/meedoen/${code}`, { replace: true });
  }, [household, navigate]);
  useEffect(() => {
    loadCatalog().catch(() => {}); // lukt het niet, dan blijft de laatst bekende lijst staan
  }, []);
  return (
    <div className="shell">
      <div className={`content ${transition}`} key={pathname}>
        {pathname === '/chef' && <InstallBanner />}
        <Rondleiding />
        <Routes>
          <Route path="/" element={<Navigate to="/chef" replace />} />
          <Route path="/chef" element={<Chef />} />
          <Route path="/recepten" element={<Recipes />} />
          <Route path="/recepten/nieuw" element={<NewRecipe />} />
          <Route path="/recepten/:id" element={<RecipeDetail />} />
          <Route path="/recepten/:id/bewerken" element={<RecipeEdit />} />
          <Route path="/ingredienten" element={<Ingredients />} />
          <Route path="/boodschappen" element={<Shopping />} />
          <Route path="/weekmenu" element={<WeekMenu />} />
          <Route path="/instellingen" element={<Settings />} />
          <Route path="/uitgaven" element={<Uitgaven />} />
          <Route path="/wrapped" element={<Wrapped />} />
          <Route path="/afdelingen" element={<Afdelingen />} />
          <Route path="/nieuw" element={<Nieuw />} />
          <Route path="/aanbiedingen" element={<AanbiedingenInstellingen />} />
          <Route path="/beheer" element={<Admin />} />
          <Route path="/beheer/:deel" element={<Admin />} />
          <Route path="/beheer/:deel/:id" element={<Admin />} />
          <Route path="/koppelingen" element={<Koppelingen />} />
          <Route path="/abonnement" element={<Subscription />} />
          <Route path="/kaarten" element={<Kaarten />} />
          <Route path="/kaarten/nieuw" element={<KaartForm />} />
          <Route path="/kaarten/:id" element={<KaartDetail />} />
          <Route path="/kaarten/:id/bewerken" element={<KaartForm />} />
          <Route path="*" element={<Navigate to="/chef" replace />} />
        </Routes>
      </div>
      <nav className="tabbar" ref={tabbar}>
        <span className="tab-indicator" aria-hidden="true" />
        {nav.map((item) => (
          <NavLink key={item.id} to={item.path} aria-label={item.label()}><item.icon /><span className="tab-label">{item.label()}</span></NavLink>
        ))}
        <NavLink to="/instellingen" aria-label={t('Meer')}><Menu /><span className="tab-label">{t('Meer')}</span></NavLink>
      </nav>
    </div>
  );
}
