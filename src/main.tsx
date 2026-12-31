import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import '@/index.css';
import '@/app.css';
import { DemoBar } from '@/demo/DemoBar';
import '@/demo/demo.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DemoBar />
    <App />
  </StrictMode>,
);
