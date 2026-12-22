import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

const root = document.getElementById('root') as HTMLElement;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);
// Built pages arrive already rendered; the dev server's do not.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
