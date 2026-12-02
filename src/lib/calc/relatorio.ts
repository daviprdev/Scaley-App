/** Agregações para relatórios. Totais sempre separados por moeda. */
import type { DataISO, Escopo, MesISO, Moeda, Transacao } from '@/types/domain';
import { mesDe } from './datas';
import { somar } from './dinheiro';

export interface FiltrosRelatorio {
  de: DataISO;
  ate: DataISO;
  escopo?: Escopo;
  categoriaId?: string;
  contaId?: string;
  cartaoId?: string;
  operacaoId?: string;
}

export function filtrarTransacoes(transacoes: readonly Transacao[], f: FiltrosRelatorio): Transacao[] {
  return transacoes.filter(
    (t) =>
      t.data >= f.de &&
      t.data <= f.ate &&
      (!f.escopo || t.escopo === f.escopo) &&
      (!f.categoriaId || t.categoriaId === f.categoriaId) &&
      (!f.contaId || t.contaId === f.contaId || t.contaDestinoId === f.contaId) &&
      (!f.cartaoId || t.cartaoId === f.cartaoId) &&
      (!f.operacaoId || t.operacaoId === f.operacaoId),
  );
}

export interface Totais {
  entradas: number;
  saidas: number;
  resultado: number;
  ajustes: number;
  quantidade: number;
}

/** Receitas e despesas por moeda. Transferências são neutras; ajustes ficam à parte. */
export function totaisPorMoeda(transacoes: readonly Transacao[]): Record<Moeda, Totais> {
  const calc = (moeda: Moeda): Totais => {
    const ts = transacoes.filter((t) => t.moeda === moeda);
    const entradas = somar(ts.filter((t) => t.tipo === 'receita').map((t) => t.valor));
    const saidas = somar(ts.filter((t) => t.tipo === 'despesa').map((t) => t.valor));
    const ajustes = somar(ts.filter((t) => t.tipo === 'ajuste').map((t) => t.valor));
    return { entradas, saidas, resultado: somar([entradas, -saidas]), ajustes, quantidade: ts.length };
  };
  return { BRL: calc('BRL'), USDT: calc('USDT') };
}

/** Σ despesas por categoria numa moeda, do maior para o menor. */
export function despesasPorCategoria(
  transacoes: readonly Transacao[],
  moeda: Moeda,
): { categoriaId: string | null; total: number }[] {
  const m = new Map<string | null, number>();
  for (const t of transacoes) {
    if (t.tipo !== 'despesa' || t.moeda !== moeda) continue;
    const k = t.categoriaId ?? null;
    m.set(k, somar([m.get(k) ?? 0, t.valor]));
  }
  return [...m.entries()].map(([categoriaId, total]) => ({ categoriaId, total })).sort((a, b) => b.total - a.total);
}

export interface LinhaMensal {
  mes: MesISO;
  receitas: number;
  despesas: number;
  resultado: number;
  /** Variação das despesas vs mês anterior; null se o anterior é 0 ou não existe. */
  variacaoDespesas: number | null;
}

/** Comparativo mês a mês numa moeda para os meses informados (em ordem). */
export function comparativoMensal(transacoes: readonly Transacao[], meses: readonly MesISO[], moeda: Moeda): LinhaMensal[] {
  const out: LinhaMensal[] = [];
  for (const mes of meses) {
    const ts = transacoes.filter((t) => t.moeda === moeda && mesDe(t.data) === mes);
    const receitas = somar(ts.filter((t) => t.tipo === 'receita').map((t) => t.valor));
    const despesas = somar(ts.filter((t) => t.tipo === 'despesa').map((t) => t.valor));
    const ant = out[out.length - 1];
    out.push({
      mes,
      receitas,
      despesas,
      resultado: somar([receitas, -despesas]),
      variacaoDespesas: ant && ant.despesas > 0 ? (despesas - ant.despesas) / ant.despesas : null,
    });
  }
  return out;
}
