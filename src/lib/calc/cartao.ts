/** Ciclos de fatura, limite disponível e status de pagamento. */
import type { Cartao, DataISO, Fatura, MesISO, StatusFatura, Transacao } from '@/types/domain';
import { dataNoMes, mesDe, somarMeses } from './datas';
import { somar } from './dinheiro';

/**
 * Ciclo (mês de fechamento) de uma compra: antes do dia de fechamento cai no próprio mês;
 * no dia de fechamento ou depois, no mês seguinte.
 */
export function cicloDaCompra(data: DataISO, diaFechamento: number): MesISO {
  const m = mesDe(data);
  return data < dataNoMes(m, diaFechamento) ? m : somarMeses(m, 1);
}

/** Datas de fechamento e vencimento de um ciclo. Vencimento ≤ fechamento cai no mês seguinte. */
export function datasDoCiclo(
  ciclo: MesISO,
  diaFechamento: number,
  diaVencimento: number,
): { dataFechamento: DataISO; dataVencimento: DataISO } {
  const dataFechamento = dataNoMes(ciclo, diaFechamento);
  const mesVenc = diaVencimento > diaFechamento ? ciclo : somarMeses(ciclo, 1);
  return { dataFechamento, dataVencimento: dataNoMes(mesVenc, diaVencimento) };
}

/**
 * Ciclo onde a compra deve entrar: o ciclo natural ou, se aquela fatura já não está aberta,
 * o primeiro ciclo seguinte cuja fatura está aberta (ou ainda não existe).
 */
export function cicloDestino(
  data: DataISO,
  cartao: Pick<Cartao, 'id' | 'diaFechamento'>,
  faturas: readonly Pick<Fatura, 'cartaoId' | 'ciclo' | 'status'>[],
): MesISO {
  let ciclo = cicloDaCompra(data, cartao.diaFechamento);
  for (let i = 0; i < 120; i++) {
    const f = faturas.find((x) => x.cartaoId === cartao.id && x.ciclo === ciclo);
    if (!f || f.status === 'aberta') return ciclo;
    ciclo = somarMeses(ciclo, 1);
  }
  return ciclo;
}

/** Total da fatura = Σ compras (despesas) vinculadas a ela. */
export function totalFatura(transacoes: readonly Transacao[], faturaId: string): number {
  return somar(
    transacoes.filter((t) => t.faturaId === faturaId && t.origem === 'cartao' && t.tipo === 'despesa').map((t) => t.valor),
  );
}

/** Σ pagamentos (transferências banco→cartão) vinculados à fatura. */
export function totalPagoFatura(transacoes: readonly Transacao[], faturaId: string): number {
  return somar(
    transacoes.filter((t) => t.faturaId === faturaId && t.vinculo === 'pagamentoFatura').map((t) => t.valor),
  );
}

export function valorEmAberto(f: Pick<Fatura, 'total' | 'valorPago'>): number {
  return Math.max(0, somar([f.total, -f.valorPago]));
}

/** Status coerente com total/pago. 'aberta' e 'fechada' só mudam quando há pagamento. */
export function statusDaFatura(atual: StatusFatura, total: number, pago: number): StatusFatura {
  if (pago > 0 && pago >= total) return 'paga';
  if (pago > 0) return 'parcial';
  if (atual === 'paga' || atual === 'parcial') return total > 0 ? 'fechada' : 'aberta';
  return atual;
}

/** Limite disponível = limite − Σ valor em aberto das faturas do cartão. */
export function limiteDisponivel(cartao: Pick<Cartao, 'id' | 'limite'>, faturas: readonly Fatura[]): number {
  const usado = somar(faturas.filter((f) => f.cartaoId === cartao.id).map(valorEmAberto));
  return somar([cartao.limite, -usado]);
}

/** Uma fatura aberta deve fechar quando a data de fechamento chegou. */
export function deveFechar(f: Pick<Fatura, 'status' | 'dataFechamento'>, hoje: DataISO): boolean {
  return f.status === 'aberta' && hoje >= f.dataFechamento;
}

/** Fatura aberta corrente do cartão (a de menor ciclo ainda aberta). */
export function faturaAbertaAtual(cartaoId: string, faturas: readonly Fatura[]): Fatura | null {
  return (
    [...faturas]
      .filter((f) => f.cartaoId === cartaoId && f.status === 'aberta')
      .sort((a, b) => a.ciclo.localeCompare(b.ciclo))[0] ?? null
  );
}

/** Σ valor em aberto das faturas dos cartões que esta conta paga. */
export function emAbertoPorBancoPagador(
  cartoes: readonly Pick<Cartao, 'id' | 'bancoPagadorId'>[],
  faturas: readonly Fatura[],
  contaId: string,
): number {
  const ids = new Set(cartoes.filter((c) => c.bancoPagadorId === contaId).map((c) => c.id));
  return somar(faturas.filter((f) => ids.has(f.cartaoId)).map(valorEmAberto));
}
