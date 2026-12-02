/**
 * Resumo diário: no horário escolhido (ou no primeiro desbloqueio depois dele, no mesmo dia)
 * mostra quanto ganhou, gastou e lucrou hoje. Uma vez por dia.
 */
import { useEffect } from 'react';
import { atualizarConfig, NOTIFICACOES_PADRAO } from '@/domain/config';
import { moeda } from '@/lib/format';
import { notificar } from '@/lib/notificacoes';
import { useApp } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { resumoDoDia } from '@/store/visoes';

export function useResumoDiario() {
  useEffect(() => {
    const verificar = () => {
      const { estado, aplicar } = useApp.getState();
      const n = estado?.config.notificacoes;
      if (!estado || !n?.ativas || !n.resumoDiario) return;
      const hoje = hojeISO();
      const agora = new Date();
      const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
      if (hhmm < n.horaResumo || n.ultimoResumo === hoje) return;
      const r = resumoDoDia(estado, hoje);
      const corpo = n.mostrarValores
        ? `Ganhos ${moeda(r.ganhos)} · Gastos ${moeda(r.gastos)} · Lucro ${moeda(r.lucro)}`
        : 'Abra o painel para ver ganhos, gastos e lucro de hoje.';
      void notificar('Resumo do dia', corpo, `resumo-${hoje}`);
      aplicar((e) => atualizarConfig(e, { notificacoes: { ...NOTIFICACOES_PADRAO, ...e.config.notificacoes, ultimoResumo: hoje } }));
    };
    verificar();
    const i = setInterval(verificar, 60_000);
    return () => clearInterval(i);
  }, []);
}
