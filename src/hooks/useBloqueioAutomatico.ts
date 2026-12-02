/**
 * Bloqueio automático:
 *  - inatividade maior que config.bloqueioSegundos;
 *  - janela perde o foco: máscara imediata nos valores; se não voltar em 30 s, bloqueia;
 *  - aba/app vai para segundo plano (visibilitychange): bloqueia na hora.
 */
import { useEffect } from 'react';
import { useApp } from '@/store/app';
import { descarregar } from '@/store/persistencia';

export const TOLERANCIA_SEM_FOCO_MS = 30_000;

export function useBloqueioAutomatico() {
  const aberto = useApp((s) => s.fase === 'aberto');
  const segundos = useApp((s) => s.estado?.config.bloqueioSegundos ?? 300);

  useEffect(() => {
    if (!aberto) return;
    const { bloquear, mascarar } = useApp.getState();
    let inatividade: ReturnType<typeof setTimeout>;
    let semFoco: ReturnType<typeof setTimeout> | undefined;

    const reiniciar = () => {
      clearTimeout(inatividade);
      inatividade = setTimeout(() => void bloquear(), segundos * 1000);
    };
    const aoPerderFoco = () => {
      mascarar(true);
      clearTimeout(semFoco);
      semFoco = setTimeout(() => void bloquear(), TOLERANCIA_SEM_FOCO_MS);
      void descarregar();
    };
    const aoGanharFoco = () => {
      clearTimeout(semFoco);
      mascarar(false);
      reiniciar();
    };
    const aoSair = () => void descarregar();
    const aoMudarVisibilidade = () => {
      if (document.visibilityState === 'hidden') void bloquear();
    };

    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
    eventos.forEach((ev) => window.addEventListener(ev, reiniciar, { passive: true }));
    window.addEventListener('blur', aoPerderFoco);
    window.addEventListener('focus', aoGanharFoco);
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    window.addEventListener('pagehide', aoSair);
    if (!document.hasFocus()) mascarar(true);
    reiniciar();

    return () => {
      clearTimeout(inatividade);
      clearTimeout(semFoco);
      eventos.forEach((ev) => window.removeEventListener(ev, reiniciar));
      window.removeEventListener('blur', aoPerderFoco);
      window.removeEventListener('focus', aoGanharFoco);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      window.removeEventListener('pagehide', aoSair);
    };
  }, [aberto, segundos]);
}
