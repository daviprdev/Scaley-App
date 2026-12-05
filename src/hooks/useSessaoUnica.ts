/**
 * Uma sessão aberta por vez: quando outra aba/janela desbloqueia o cofre, esta se bloqueia.
 * Evita que duas abas gravem versões diferentes do mesmo cofre (a última apagaria a outra).
 */
import { useEffect } from 'react';
import { useApp } from '@/store/app';

const CANAL = 'painel-financeiro-sessao';
const idAba = Math.random().toString(36).slice(2);

export function useSessaoUnica() {
  const aberto = useApp((s) => s.fase === 'aberto');
  useEffect(() => {
    if (!aberto || typeof BroadcastChannel === 'undefined') return;
    const canal = new BroadcastChannel(CANAL);
    canal.onmessage = (ev: MessageEvent<{ tipo: string; aba: string }>) => {
      if (ev.data?.tipo === 'aberto' && ev.data.aba !== idAba) void useApp.getState().bloquear();
    };
    canal.postMessage({ tipo: 'aberto', aba: idAba });
    return () => canal.close();
  }, [aberto]);
}
