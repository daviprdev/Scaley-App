import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { iniciarAtualizacoes } from './store/atualizacao';
import { App } from './App';
import './index.css';

iniciarAtualizacoes();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
