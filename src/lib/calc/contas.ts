/** Saldos de contas bancárias e totais por moeda. BRL e USDT nunca se somam. */
import type { ContaBancaria, Moeda, Transacao } from '@/types/domain';
import { somar } from './dinheiro';

/**
 * Efeito de uma transação no saldo de uma conta específica.
 * Transações de cartão não mexem em banco (só o pagamento da fatura, que é origem 'banco').
 */
export function efeitoNoSaldo(t: Transacao, contaId: string): number {
  if (t.origem !== 'banco') return 0;
  switch (t.tipo) {
    case 'despesa':
      return t.contaId === contaId ? -t.valor : 0;
    case 'receita':
      return t.contaId === contaId ? t.valor : 0;
    case 'ajuste':
      return t.contaId === contaId ? t.valor : 0;
    case 'transferencia': {
      let e = 0;
      if (t.contaId === contaId) e -= t.valor;
      if (t.contaDestinoId === contaId) e += t.valor;
      return e;
    }
  }
}

/** saldoAtual = saldoInicial + Σ efeitos */
export function saldoDaConta(conta: Pick<ContaBancaria, 'id' | 'saldoInicial'>, transacoes: readonly Transacao[]): number {
  return somar([conta.saldoInicial, ...transacoes.map((t) => efeitoNoSaldo(t, conta.id))]);
}

/** Σ saldoAtual das contas ativas da moeda. */
export function saldoConsolidado(contas: readonly ContaBancaria[], moeda: Moeda): number {
  return somar(contas.filter((c) => c.ativa && c.moeda === moeda).map((c) => c.saldoAtual));
}

/** Estimativa em BRL de um valor em USDT pela cotação manual. Sempre rotulada como estimativa. */
export function equivalenciaEstimada(valorUsdt: number, cotacao: number): number | null {
  if (!(cotacao > 0)) return null;
  return valorUsdt * cotacao;
}

/** Saldo que a conta teria depois de aplicar uma transação nova (para o toast/aviso). */
export function saldoAposTransacao(saldoAtual: number, t: Transacao, contaId: string): number {
  return somar([saldoAtual, efeitoNoSaldo(t, contaId)]);
}

/** Saldo que sobra depois de quitar o valor em aberto das faturas pagas por esta conta. */
export function saldoAposFaturas(saldo: number, emAbertoFaturas: number): number {
  return somar([saldo, -emAbertoFaturas]);
}
