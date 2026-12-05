/** Gasto por categoria e tetos mensais. */
import type { Categoria, Escopo, MesISO, Moeda, Transacao } from '@/types/domain';
import { mesDe } from './datas';
import { somar } from './dinheiro';

/** Σ despesas por categoria em um mês (por escopo e moeda). */
export function gastoPorCategoriaNoMes(
  transacoes: readonly Transacao[],
  mes: MesISO,
  escopo: Escopo,
  moeda: Moeda = 'BRL',
): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of transacoes) {
    if (t.tipo !== 'despesa' || t.escopo !== escopo || t.moeda !== moeda || mesDe(t.data) !== mes || !t.categoriaId) continue;
    m.set(t.categoriaId, somar([m.get(t.categoriaId) ?? 0, t.valor]));
  }
  return m;
}

/** Σ despesas do mês no escopo e moeda. */
export function gastoDoMes(transacoes: readonly Transacao[], mes: MesISO, escopo: Escopo, moeda: Moeda = 'BRL'): number {
  return somar(
    transacoes
      .filter((t) => t.tipo === 'despesa' && t.escopo === escopo && t.moeda === moeda && mesDe(t.data) === mes)
      .map((t) => t.valor),
  );
}

export interface EstouroTeto {
  categoria: Categoria;
  gasto: number;
  teto: number;
  excesso: number;
}

/** Categorias cujo gasto do mês passou do teto. */
export function estourosDeTeto(categorias: readonly Categoria[], gastos: ReadonlyMap<string, number>): EstouroTeto[] {
  const out: EstouroTeto[] = [];
  for (const c of categorias) {
    if (c.tetoMensal === undefined || c.tetoMensal <= 0) continue;
    const gasto = gastos.get(c.id) ?? 0;
    if (gasto > c.tetoMensal) out.push({ categoria: c, gasto, teto: c.tetoMensal, excesso: somar([gasto, -c.tetoMensal]) });
  }
  return out.sort((a, b) => b.excesso - a.excesso);
}

/** O lançamento novo faria o gasto passar do teto? */
export function excederiaTeto(teto: number | undefined, gastoAtual: number, valorNovo: number): boolean {
  if (teto === undefined || teto <= 0) return false;
  return somar([gastoAtual, valorNovo]) > teto;
}
