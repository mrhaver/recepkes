import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import App from './App';
import { TraagMelding } from './components/TraagMelding';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { naarBoven } from './lib/scroll';
import './lib/install'; // vangt het installatie-event van de browser vroeg op
import { luisterNaarMeldingen } from './lib/push';
import { verwerkGedeeld } from './lib/gedeeld';
import { zetThema } from './lib/thema';

verwerkGedeeld();
zetThema();

luisterNaarMeldingen();

// Beta-omgeving herkenbaar maken (zie deploy.yml: VITE_OMGEVING=beta)
if (import.meta.env.VITE_OMGEVING === 'beta') {
  document.title = 'Recepkes beta';
  document.documentElement.classList.add('beta');
  const badge = document.createElement('div');
  badge.className = 'beta-badge';
  badge.textContent = 'BETA';
  document.body.appendChild(badge);
}

// Na herladen niet zelf naar de oude scrollpositie springen: op de iPhone (app op het beginscherm) raakte
// daardoor de vaste menubalk los en scrolde hij mee. De app begint elke pagina bovenaan (zie App.tsx).
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/** Nieuwe versie laden op een rustig moment: app in beeld, niet aan het typen, bovenaan gescrold. */
let herladen = false;
function laadNieuweVersie(apply: () => void) {
  if (herladen) return;
  herladen = true;
  const probeer = () => {
    const bezig = document.visibilityState !== 'visible' || !!document.activeElement?.matches('input, textarea, select');
    if (bezig) {
      setTimeout(probeer, 2000);
      return;
    }
    naarBoven();
    // Zodra de nieuwe versie de pagina overneemt: herladen (ook als workbox-window dat zelf niet doet)
    navigator.serviceWorker?.addEventListener('controllerchange', () => location.reload(), { once: true });
    requestAnimationFrame(apply);
  };
  setTimeout(probeer, 1000);
}

// Nieuwe versie automatisch ophalen en herladen. Vooral nodig voor de app op het beginscherm,
// die vaak niet opnieuw opstart maar alleen weer naar voren komt.
const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => registration.update().catch(() => {});
    setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  },
  onNeedRefresh() {
    laadNieuweVersie(() => updateSW(true));
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <AuthProvider>
        <App />
        <TraagMelding />
      </AuthProvider>
    </HashRouter>
  </React.StrictMode>,
);
