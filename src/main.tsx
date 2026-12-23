import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const onMobileRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/mobile');
  void navigator.serviceWorker
    .getRegistrations()
    .then((regs) =>
      Promise.all(
        regs
          .filter((r) => !(onMobileRoute && r.active?.scriptURL.includes('mobile-sw.js')))
          .map((r) => r.unregister())
      )
    )
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(<App />);
