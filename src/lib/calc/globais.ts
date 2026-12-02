/** Indicadores globais de caixa (sempre em BRL; USDT fica em linha separada). */
import type { DataISO, Transacao } from '@/types/domain';
import { naJanela } from './datas';
import { dividir, somar } from './dinheiro';

export const JANELA_BURN = 30;

/** Saídas = despesas em BRL (banco ou cartão). Transferências, pagamentos de fatura e ajustes não contam. */
export function ehSaidaBRL(t: Transacao): boolean {
  return t.tipo === 'despesa' && t.moeda === 'BRL';
}

/** burnRate30d = Σ saídas dos últimos 30 dias ÷ 30 */
export function burnRate30d(transacoes: readonly Transacao[], hoje: DataISO): number {
  const total = somar(transacoes.filter((t) => ehSaidaBRL(t) && naJanela(t.data, hoje, JANELA_BURN)).map((t) => t.valor));
  return total / JANELA_BURN;
}

/** runwayDias = saldoConsolidadoBRL ÷ burnRate30d; null se burn 0. Saldo negativo → 0 dias. */
export function runwayDias(saldoBRL: number, burn: number): number | null {
  const r = dividir(saldoBRL, burn);
  if (r === null) return null;
  return Math.max(0, r);
}
