import { create } from 'zustand';

export interface PedidoLancamento {
  editarId?: string;
  operacaoId?: string;
  tipo?: 'despesa' | 'receita';
}

export const useLancamento = create<{ pedido: PedidoLancamento | null }>(() => ({ pedido: null }));
export const abrirLancamento = (p: PedidoLancamento = {}) => useLancamento.setState({ pedido: p });
export const fecharLancamento = () => useLancamento.setState({ pedido: null });
