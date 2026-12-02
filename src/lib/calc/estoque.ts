/** Estoque de insumos: saldo e custo médio ponderado a partir dos movimentos. */
import type { MovimentoEstoque } from '@/types/domain';
import { arred2 } from './dinheiro';

export interface EstadoInsumo {
  estoque: number;
  custoUnitario: number;
  /** Menor saldo atingido ao longo do histórico (para detectar estoque negativo). */
  minimo: number;
}

const arred4 = (n: number) => Math.round(n * 10_000) / 10_000;

function ordenar(movs: readonly MovimentoEstoque[]): MovimentoEstoque[] {
  return [...movs].sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm));
}

/**
 * Percorre os movimentos em ordem: compra entra pelo custo médio ponderado,
 * consumo sai pelo custo médio vigente, ajuste altera só a quantidade.
 */
export function estadoInsumo(movimentos: readonly MovimentoEstoque[], custoInicial = 0): EstadoInsumo {
  let estoque = 0;
  let custo = custoInicial;
  let minimo = 0;
  for (const m of ordenar(movimentos)) {
    if (m.tipo === 'compra') {
      const novo = estoque + m.quantidade;
      custo = novo > 0 ? (Math.max(estoque, 0) * custo + m.quantidade * m.custoUnitario) / novo : m.custoUnitario;
      estoque = novo;
    } else if (m.tipo === 'consumo') {
      estoque -= m.quantidade;
    } else {
      estoque += m.quantidade;
    }
    estoque = arred4(estoque);
    minimo = Math.min(minimo, estoque);
  }
  return { estoque, custoUnitario: arred4(custo), minimo };
}

/** Consumo permitido só até o disponível. */
export function podeConsumir(disponivel: number, quantidade: number): boolean {
  return quantidade > 0 && quantidade <= disponivel + 1e-9;
}

/** Valor do estoque pelo custo médio. */
export function valorEmEstoque(estoque: number, custoUnitario: number): number {
  return arred2(estoque * custoUnitario);
}

/** Σ quantidade × custoUnitário (custo previsto de um conjunto de consumos). */
export function custoDeConsumo(itens: readonly { quantidade: number; custoUnitario: number }[]): number {
  return arred2(itens.reduce((s, i) => s + i.quantidade * i.custoUnitario, 0));
}

/** Disponível para um dia em edição: estoque atual + o que esse mesmo dia já tinha consumido. */
export function disponivelParaDia(estoqueAtual: number, consumidoPeloDia: number): number {
  return Math.round((estoqueAtual + consumidoPeloDia) * 10_000) / 10_000;
}
