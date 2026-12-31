import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import '@/index.css';
import '@/app.css';
import { startLang } from '@/lib/i18n';
import { DemoBar } from '@/demo/DemoBar';
import '@/demo/demo.css';

void startLang().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <DemoBar />
      <App />
    </StrictMode>,
  ),
);
