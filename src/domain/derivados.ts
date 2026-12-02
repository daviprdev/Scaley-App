/**
 * Campos derivados (saldoAtual, total/valorPago/status de fatura, estoque e custo médio)
 * são sempre recalculados a partir dos fatos (transações e movimentos). Assim, excluir
 * uma transação reverte saldo, fatura e estoque automaticamente.
 */
import type { Estado } from '@/types/domain';
import { saldoDaConta } from '@/lib/calc/contas';
import { statusDaFatura, totalFatura, totalPagoFatura } from '@/lib/calc/cartao';
import { estadoInsumo } from '@/lib/calc/estoque';
import { falhar } from './base';

export function recalcular(e: Estado): Estado {
  const contas = e.contas.map((c) => {
    const saldoAtual = saldoDaConta(c, e.transacoes);
    return saldoAtual === c.saldoAtual ? c : { ...c, saldoAtual };
  });

  const faturas = e.faturas.map((f) => {
    const total = totalFatura(e.transacoes, f.id);
    const valorPago = totalPagoFatura(e.transacoes, f.id);
    const status = statusDaFatura(f.status, total, valorPago);
    return total === f.total && valorPago === f.valorPago && status === f.status ? f : { ...f, total, valorPago, status };
  });

  const insumos = e.insumos.map((i) => {
    const r = estadoInsumo(e.movimentos.filter((m) => m.insumoId === i.id), i.custoUnitario);
    if (r.estoque < -1e-9) falhar(`Estoque de "${i.nome}" ficaria negativo (${r.estoque} ${i.unidade}).`);
    return r.estoque === i.estoqueAtual && r.custoUnitario === i.custoUnitario
      ? i
      : { ...i, estoqueAtual: r.estoque, custoUnitario: r.custoUnitario };
  });

  return { ...e, contas, faturas, insumos };
}
