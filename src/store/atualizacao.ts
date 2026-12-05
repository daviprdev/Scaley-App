/**
 * Atualização do app (service worker em modo 'prompt').
 * - Com o cofre bloqueado: aplica na hora (nada a perder).
 * - Com o cofre aberto: mostra aviso; ao confirmar, grava o pendente e só então recarrega.
 * - Procura versão nova ao abrir, ao voltar para o app e a cada 30 minutos.
 */
import { create } from 'zustand';
import { registerSW } from 'virtual:pwa-register';
import { useApp } from './app';
import { descarregar } from './persistencia';

export const VERSAO_APP: string = __VERSAO_APP__;

interface AtualizacaoStore {
  disponivel: boolean;
}

export const useAtualizacao = create<AtualizacaoStore>(() => ({ disponivel: false }));

let atualizarSW: ((recarregar?: boolean) => Promise<void>) | null = null;

/**
 * Grava o que estiver pendente e troca para a versão nova: manda o service worker em espera assumir
 * (SKIP_WAITING) e recarrega quando ele passa a controlar a página.
 */
export async function aplicarAtualizacao(): Promise<void> {
  await descarregar();
  const reg = await navigator.serviceWorker?.getRegistration();
  const esperando = reg?.waiting;
  if (!esperando) {
    await atualizarSW?.(true);
    window.location.reload();
    return;
  }
  let recarregou = false;
  const recarregar = () => {
    if (recarregou) return;
    recarregou = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', recarregar, { once: true });
  esperando.postMessage({ type: 'SKIP_WAITING' });
  setTimeout(recarregar, 4000); // garantia, caso o evento não chegue
}

export function iniciarAtualizacoes(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  atualizarSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (useApp.getState().fase !== 'aberto') void aplicarAtualizacao();
      else useAtualizacao.setState({ disponivel: true });
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const checar = () => {
        if (navigator.onLine !== false) void reg.update().catch(() => undefined);
      };
      checar();
      setInterval(checar, 30 * 60_000);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checar());
      window.addEventListener('online', checar);
    },
  });
  // Atualização pendente + cofre bloqueado (inclusive ao ir para segundo plano) → aplica.
  useApp.subscribe((s, antes) => {
    if (antes.fase === 'aberto' && s.fase !== 'aberto' && useAtualizacao.getState().disponivel) void aplicarAtualizacao();
  });
}
