import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { iniciarAtualizacoes } from './store/atualizacao';
import { ouvirSyncAutomatico } from './store/sync';
import { App } from './App';
import './index.css';

iniciarAtualizacoes();
ouvirSyncAutomatico();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
