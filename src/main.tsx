import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

declare global {
  interface Window {
    __KORPUS_MOUNTED__?: boolean;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  window.__KORPUS_MOUNTED__ = true;
  try {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Ошибка запуска интерфейса.';
    rootEl.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'boot-fallback';
    const title = document.createElement('div');
    title.style.color = '#f2efe8';
    title.textContent = 'КОРПУС-4 · ОШИБКА ЗАПУСКА';
    const detail = document.createElement('div');
    detail.style.color = '#a8a39a';
    detail.textContent = msg;
    wrap.appendChild(title);
    wrap.appendChild(detail);
    rootEl.appendChild(wrap);
  }
}
