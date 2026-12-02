/** Rótulos de exibição compartilhados. */
import type { Fatura, StatusOperacao, TipoTransacao } from '@/types/domain';

export const ROTULO_TIPO: Record<TipoTransacao, string> = { despesa: 'Despesa', receita: 'Receita', transferencia: 'Transferência', ajuste: 'Ajuste' };

export const ROTULO_STATUS: Record<StatusOperacao, string> = {
  simulada: 'Simulada',
  ativa: 'Ativa',
  pausada: 'Pausada',
  encerrada: 'Encerrada',
  morta: 'Morta',
};

export const ROTULO_FATURA: Record<Fatura['status'], string> = { aberta: 'Aberta', fechada: 'Fechada', paga: 'Paga', parcial: 'Parcial' };
