/** Confirmação global via promessa: `if (await confirmar({...})) ...` */
import { create } from 'zustand';

export interface PedidoConfirmacao {
  titulo: string;
  texto: string;
  confirmar?: string;
  perigo?: boolean;
  resolver: (ok: boolean) => void;
}

export const useConfirmacao = create<{ pedido: PedidoConfirmacao | null }>(() => ({ pedido: null }));

export function confirmar(p: Omit<PedidoConfirmacao, 'resolver'>): Promise<boolean> {
  return new Promise((resolver) => useConfirmacao.setState({ pedido: { ...p, resolver } }));
}
