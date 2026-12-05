/** Insumos e movimentos de estoque. */
import type { DataISO, Escopo, Estado, Insumo, MovimentoEstoque, OrigemTransacao } from '@/types/domain';
import { arred2 } from '@/lib/calc/dinheiro';
import { recalcular } from './derivados';
import { buscar, dataValida, exigir, nome, trocar, valorNaoNegativo, valorPositivo, type Ctx } from './base';
import { lancar } from './financeiro';

export interface DadosInsumo {
  nome: string;
  unidade: string;
  escopo: Escopo;
  custoUnitario: number;
}

export function criarInsumo(e: Estado, d: DadosInsumo, ctx: Ctx): Estado {
  const i: Insumo = {
    id: ctx.novoId(),
    nome: nome(d.nome, 'Nome', 60),
    unidade: nome(d.unidade, 'Unidade', 20),
    escopo: d.escopo,
    custoUnitario: valorNaoNegativo(d.custoUnitario, 'Custo unitário'),
    estoqueAtual: 0,
  };
  return { ...e, insumos: [...e.insumos, i] };
}

/** Custo unitário só é editável enquanto não há compras (depois vira média ponderada). */
export function editarInsumo(e: Estado, d: DadosInsumo & { id: string }): Estado {
  const i = buscar(e.insumos, d.id, 'Insumo');
  const temCompra = e.movimentos.some((m) => m.insumoId === i.id && m.tipo === 'compra');
  return recalcular({
    ...e,
    insumos: trocar(e.insumos, {
      ...i,
      nome: nome(d.nome, 'Nome', 60),
      unidade: nome(d.unidade, 'Unidade', 20),
      escopo: d.escopo,
      custoUnitario: temCompra ? i.custoUnitario : valorNaoNegativo(d.custoUnitario, 'Custo unitário'),
    }),
  });
}

export function excluirInsumo(e: Estado, id: string): Estado {
  buscar(e.insumos, id, 'Insumo');
  exigir(!e.movimentos.some((m) => m.insumoId === id), 'Insumo com movimentos não pode ser excluído.');
  return { ...e, insumos: e.insumos.filter((i) => i.id !== id) };
}

export interface DadosCompra {
  insumoId: string;
  quantidade: number;
  valorTotal: number;
  data: DataISO;
  origem: OrigemTransacao;
  contaId?: string;
  cartaoId?: string;
  categoriaId?: string;
}

/** Compra = despesa no banco/cartão + entrada de estoque, na mesma mutação (atômica). */
export function comprarInsumo(e: Estado, d: DadosCompra, ctx: Ctx): Estado {
  const ins = buscar(e.insumos, d.insumoId, 'Insumo');
  const quantidade = valorPositivo(d.quantidade, 'Quantidade');
  const valorTotal = valorPositivo(d.valorTotal, 'Valor total');
  const categoriaId =
    d.categoriaId ??
    e.categorias.find((c) => c.escopo === ins.escopo && !c.arquivada && c.nome.toLowerCase() === ins.nome.toLowerCase())?.id;
  const { estado, transacao } = lancar(
    e,
    {
      escopo: ins.escopo,
      tipo: 'despesa',
      valor: valorTotal,
      data: d.data,
      categoriaId,
      origem: d.origem,
      contaId: d.contaId,
      cartaoId: d.cartaoId,
      descricao: `Compra de ${quantidade} ${ins.unidade} de ${ins.nome}`,
    },
    ctx,
    { vinculo: 'compraInsumo' },
  );
  const m: MovimentoEstoque = {
    id: ctx.novoId(),
    insumoId: ins.id,
    tipo: 'compra',
    quantidade,
    custoUnitario: valorTotal / quantidade,
    data: transacao.data,
    transacaoId: transacao.id,
    criadoEm: ctx.agora,
  };
  return recalcular({ ...estado, movimentos: [...estado.movimentos, m] });
}

export function ajustarEstoque(e: Estado, d: { insumoId: string; delta: number; motivo: string; data: DataISO }, ctx: Ctx): Estado {
  const ins = buscar(e.insumos, d.insumoId, 'Insumo');
  exigir(Number.isFinite(d.delta) && d.delta !== 0, 'Informe a diferença do ajuste.');
  exigir(d.motivo.trim().length >= 3, 'Informe o motivo do ajuste.');
  const m: MovimentoEstoque = {
    id: ctx.novoId(),
    insumoId: ins.id,
    tipo: 'ajuste',
    quantidade: Math.round(d.delta * 10_000) / 10_000,
    custoUnitario: arred2(ins.custoUnitario),
    data: dataValida(d.data),
    motivo: d.motivo.trim(),
    criadoEm: ctx.agora,
  };
  return recalcular({ ...e, movimentos: [...e.movimentos, m] });
}

/** Exclui um movimento de ajuste (compras saem pela transação, consumos pelo diário). */
export function excluirMovimentoAjuste(e: Estado, id: string): Estado {
  const m = buscar(e.movimentos, id, 'Movimento');
  exigir(m.tipo === 'ajuste', 'Compras são revertidas excluindo a transação; consumos, editando o dia da operação.');
  return recalcular({ ...e, movimentos: e.movimentos.filter((x) => x.id !== id) });
}
