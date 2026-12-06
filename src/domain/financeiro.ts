/** Bancos, cartões, faturas, categorias e transações. */
import type {
  Cartao, Categoria, ContaBancaria, DataISO, Escopo, Estado, Fatura, Moeda, OrigemTransacao, TipoCategoria, TipoConta,
  Transacao, VinculoTransacao,
} from '@/types/domain';
import { cicloDestino, datasDoCiclo, limiteDisponivel, valorEmAberto } from '@/lib/calc/cartao';
import { arred2 } from '@/lib/calc/dinheiro';
import { recalcular } from './derivados';
import {
  buscar, dataValida, diaDoMes, exigir, falhar, nome, trocar, valorNaoNegativo, valorPositivo, type Ctx,
} from './base';

/* ───────────── Contas bancárias ───────────── */

export interface DadosConta {
  nome: string;
  tipo: TipoConta;
  moeda: Moeda;
  saldoInicial: number;
  cor: string;
}

export function criarConta(e: Estado, d: DadosConta, ctx: Ctx): Estado {
  exigir(Number.isFinite(d.saldoInicial), 'Saldo inicial inválido.');
  const conta: ContaBancaria = {
    id: ctx.novoId(),
    nome: nome(d.nome),
    tipo: d.tipo,
    moeda: d.moeda,
    saldoInicial: arred2(d.saldoInicial),
    saldoAtual: arred2(d.saldoInicial),
    cor: d.cor,
    ativa: true,
    ordem: e.contas.reduce((m, c) => Math.max(m, c.ordem), -1) + 1,
  };
  return { ...e, contas: [...e.contas, conta] };
}

export function editarConta(e: Estado, d: DadosConta & { id: string }): Estado {
  const c = buscar(e.contas, d.id, 'Conta');
  const temMovimento = e.transacoes.some((t) => t.contaId === c.id || t.contaDestinoId === c.id);
  exigir(d.moeda === c.moeda || !temMovimento, 'Não é possível trocar a moeda de uma conta com lançamentos.');
  exigir(Number.isFinite(d.saldoInicial), 'Saldo inicial inválido.');
  return recalcular({
    ...e,
    contas: trocar(e.contas, { ...c, nome: nome(d.nome), tipo: d.tipo, moeda: d.moeda, saldoInicial: arred2(d.saldoInicial), cor: d.cor }),
  });
}

export function definirContaAtiva(e: Estado, id: string, ativa: boolean): Estado {
  const c = buscar(e.contas, id, 'Conta');
  if (!ativa) {
    exigir(
      !e.cartoes.some((k) => k.ativo && k.bancoPagadorId === id),
      'Esta conta paga um cartão ativo. Troque o banco pagador do cartão antes de arquivar.',
    );
  }
  return { ...e, contas: trocar(e.contas, { ...c, ativa }) };
}

/** Move a conta uma posição na ordem (dentro da mesma moeda). */
export function moverConta(e: Estado, id: string, direcao: -1 | 1): Estado {
  const c = buscar(e.contas, id, 'Conta');
  const mesmas = [...e.contas].filter((x) => x.moeda === c.moeda).sort((a, b) => a.ordem - b.ordem);
  const i = mesmas.findIndex((x) => x.id === id);
  const alvo = mesmas[i + direcao];
  if (!alvo) return e;
  return {
    ...e,
    contas: e.contas.map((x) =>
      x.id === c.id ? { ...x, ordem: alvo.ordem } : x.id === alvo.id ? { ...x, ordem: c.ordem } : x,
    ),
  };
}

export interface DadosAjuste {
  contaId: string;
  novoSaldo: number;
  motivo: string;
  data: DataISO;
  escopo: Escopo;
}

/** Ajuste não é receita nem despesa: grava o delta com sinal e exige motivo. */
export function ajustarSaldo(e: Estado, d: DadosAjuste, ctx: Ctx): Estado {
  const c = buscar(e.contas, d.contaId, 'Conta');
  exigir(Number.isFinite(d.novoSaldo), 'Saldo inválido.');
  const motivo = d.motivo.trim();
  exigir(motivo.length >= 3, 'Informe o motivo do ajuste.');
  const delta = arred2(d.novoSaldo - c.saldoAtual);
  exigir(delta !== 0, 'O novo saldo é igual ao atual.');
  const t: Transacao = {
    id: ctx.novoId(),
    escopo: d.escopo,
    tipo: 'ajuste',
    valor: delta,
    moeda: c.moeda,
    data: dataValida(d.data),
    origem: 'banco',
    contaId: c.id,
    descricao: motivo,
    criadoEm: ctx.agora,
  };
  return recalcular({ ...e, transacoes: [...e.transacoes, t] });
}

export interface DadosTransferencia {
  origemId: string;
  destinoId: string;
  valor: number;
  data: DataISO;
  descricao: string;
  escopo: Escopo;
}

/** Transferência só entre contas da mesma moeda. Neutra em relatório. */
export function transferir(e: Estado, d: DadosTransferencia, ctx: Ctx): Estado {
  exigir(d.origemId !== d.destinoId, 'Escolha contas diferentes.');
  const a = buscar(e.contas, d.origemId, 'Conta de origem');
  const b = buscar(e.contas, d.destinoId, 'Conta de destino');
  exigir(a.ativa && b.ativa, 'As duas contas precisam estar ativas.');
  exigir(a.moeda === b.moeda, 'Transferência entre moedas diferentes não é permitida (BRL ≠ USDT).');
  const t: Transacao = {
    id: ctx.novoId(),
    escopo: d.escopo,
    tipo: 'transferencia',
    valor: valorPositivo(d.valor),
    moeda: a.moeda,
    data: dataValida(d.data),
    origem: 'banco',
    contaId: a.id,
    contaDestinoId: b.id,
    descricao: d.descricao.trim() || `${a.nome} → ${b.nome}`,
    criadoEm: ctx.agora,
  };
  return recalcular({ ...e, transacoes: [...e.transacoes, t] });
}

/* ───────────── Cartões e faturas ───────────── */

export interface DadosCartao {
  nome: string;
  bancoPagadorId: string;
  limite: number;
  diaFechamento: number;
  diaVencimento: number;
}

function validarCartao(e: Estado, d: DadosCartao) {
  const banco = buscar(e.contas, d.bancoPagadorId, 'Banco pagador');
  exigir(banco.moeda === 'BRL', 'O banco pagador precisa ser uma conta em BRL.');
  return {
    nome: nome(d.nome),
    bancoPagadorId: banco.id,
    limite: valorNaoNegativo(d.limite, 'Limite'),
    diaFechamento: diaDoMes(d.diaFechamento, 'Dia de fechamento'),
    diaVencimento: diaDoMes(d.diaVencimento, 'Dia de vencimento'),
  };
}

export function criarCartao(e: Estado, d: DadosCartao, ctx: Ctx): Estado {
  const c: Cartao = { id: ctx.novoId(), ...validarCartao(e, d), ativo: true };
  return { ...e, cartoes: [...e.cartoes, c] };
}

export function editarCartao(e: Estado, d: DadosCartao & { id: string }): Estado {
  const c = buscar(e.cartoes, d.id, 'Cartão');
  return { ...e, cartoes: trocar(e.cartoes, { ...c, ...validarCartao(e, d) }) };
}

export function definirCartaoAtivo(e: Estado, id: string, ativo: boolean): Estado {
  const c = buscar(e.cartoes, id, 'Cartão');
  return { ...e, cartoes: trocar(e.cartoes, { ...c, ativo }) };
}

/** Garante a fatura do ciclo de destino da compra (criando se preciso). */
function faturaParaCompra(e: Estado, cartao: Cartao, data: DataISO, ctx: Ctx): { estado: Estado; fatura: Fatura } {
  const ciclo = cicloDestino(data, cartao, e.faturas);
  const existente = e.faturas.find((f) => f.cartaoId === cartao.id && f.ciclo === ciclo);
  if (existente) return { estado: e, fatura: existente };
  const fatura: Fatura = {
    id: ctx.novoId(),
    cartaoId: cartao.id,
    ciclo,
    total: 0,
    status: 'aberta',
    ...datasDoCiclo(ciclo, cartao.diaFechamento, cartao.diaVencimento),
    valorPago: 0,
  };
  return { estado: { ...e, faturas: [...e.faturas, fatura] }, fatura };
}

export function fecharFatura(e: Estado, id: string): Estado {
  const f = buscar(e.faturas, id, 'Fatura');
  exigir(f.status === 'aberta', 'Só faturas abertas podem ser fechadas.');
  return { ...e, faturas: trocar(e.faturas, { ...f, status: 'fechada' }) };
}

export interface DadosPagamento {
  faturaId: string;
  contaId: string;
  valor: number;
  data: DataISO;
}

/** Pagamento debita o banco escolhido numa única transação (transferência banco → cartão). */
export function pagarFatura(e: Estado, d: DadosPagamento, ctx: Ctx): Estado {
  const f = buscar(e.faturas, d.faturaId, 'Fatura');
  exigir(f.status !== 'aberta', 'Feche a fatura antes de pagar.');
  const conta = buscar(e.contas, d.contaId, 'Conta');
  exigir(conta.ativa && conta.moeda === 'BRL', 'Pague com uma conta BRL ativa.');
  const valor = valorPositivo(d.valor);
  const aberto = valorEmAberto(f);
  exigir(aberto > 0, 'Esta fatura não tem valor em aberto.');
  exigir(valor <= aberto, `O valor passa do saldo em aberto da fatura.`);
  const cartao = buscar(e.cartoes, f.cartaoId, 'Cartão');
  const t: Transacao = {
    id: ctx.novoId(),
    escopo: e.config.acentoEscopo,
    tipo: 'transferencia',
    valor,
    moeda: 'BRL',
    data: dataValida(d.data),
    origem: 'banco',
    contaId: conta.id,
    cartaoId: cartao.id,
    faturaId: f.id,
    vinculo: 'pagamentoFatura',
    descricao: `Pagamento fatura ${cartao.nome} ${f.ciclo}`,
    criadoEm: ctx.agora,
  };
  return recalcular({
    ...e,
    transacoes: [...e.transacoes, t],
    faturas: trocar(e.faturas, { ...f, bancoDebitoId: conta.id }),
  });
}

/* ───────────── Categorias ───────────── */

export interface DadosCategoria {
  nome: string;
  escopo: Escopo;
  tipo: TipoCategoria;
  cor: string;
  icone: string;
  tetoMensal?: number;
}

function teto(v: number | undefined): number | undefined {
  if (v === undefined || v === 0) return undefined;
  return valorPositivo(v, 'Teto mensal');
}

export function criarCategoria(e: Estado, d: DadosCategoria, ctx: Ctx): Estado {
  const n = nome(d.nome, 'Nome', 60);
  exigir(
    !e.categorias.some((c) => c.escopo === d.escopo && c.nome.toLowerCase() === n.toLowerCase()),
    'Já existe uma categoria com esse nome neste escopo.',
  );
  const c: Categoria = { id: ctx.novoId(), nome: n, escopo: d.escopo, tipo: d.tipo, cor: d.cor, icone: d.icone || '•', tetoMensal: teto(d.tetoMensal) };
  return { ...e, categorias: [...e.categorias, c] };
}

export function editarCategoria(e: Estado, d: DadosCategoria & { id: string }): Estado {
  const c = buscar(e.categorias, d.id, 'Categoria');
  const usada = e.transacoes.some((t) => t.categoriaId === c.id) || e.assinaturas.some((a) => a.categoriaId === c.id);
  exigir(d.escopo === c.escopo || !usada, 'Não é possível trocar o escopo de uma categoria em uso.');
  return {
    ...e,
    categorias: trocar(e.categorias, { ...c, nome: nome(d.nome, 'Nome', 60), escopo: d.escopo, tipo: d.tipo, cor: d.cor, icone: d.icone || '•', tetoMensal: teto(d.tetoMensal) }),
  };
}

export function definirCategoriaArquivada(e: Estado, id: string, arquivada: boolean): Estado {
  const c = buscar(e.categorias, id, 'Categoria');
  return { ...e, categorias: trocar(e.categorias, { ...c, arquivada }) };
}

/** Categoria com transações não pode ser excluída, só arquivada. */
export function excluirCategoria(e: Estado, id: string): Estado {
  buscar(e.categorias, id, 'Categoria');
  exigir(!e.transacoes.some((t) => t.categoriaId === id), 'Categoria com lançamentos não pode ser excluída. Arquive-a.');
  exigir(!e.assinaturas.some((a) => a.categoriaId === id), 'Categoria usada por assinatura não pode ser excluída. Arquive-a.');
  return { ...e, categorias: e.categorias.filter((c) => c.id !== id) };
}

/* ───────────── Transações ───────────── */

export interface DadosLancamento {
  escopo: Escopo;
  tipo: 'despesa' | 'receita';
  valor: number;
  data: DataISO;
  categoriaId?: string;
  origem: OrigemTransacao;
  contaId?: string;
  cartaoId?: string;
  operacaoId?: string;
  /** Gateway de pagamento (só receita em banco). */
  gatewayId?: string;
  descricao: string;
}

export interface OpcoesLancamento {
  id?: string;
  criadoEm?: string;
  vinculo?: VinculoTransacao;
  diaOperacaoId?: string;
  assinaturaId?: string;
  importId?: string;
  /** Geração automática (assinatura) não pode travar por limite; o aviso aparece no cartão. */
  permitirEstouro?: boolean;
}

/** Lança despesa ou receita aplicando todas as regras de integridade. Devolve o estado e a transação criada. */
export function lancar(
  e: Estado,
  d: DadosLancamento,
  ctx: Ctx,
  op: OpcoesLancamento = {},
): { estado: Estado; transacao: Transacao } {
  const valor = valorPositivo(d.valor);
  const data = dataValida(d.data);

  if (d.categoriaId) {
    const cat = buscar(e.categorias, d.categoriaId, 'Categoria');
    exigir(cat.escopo === d.escopo, 'A categoria é de outro escopo.');
    exigir(!cat.arquivada || op.vinculo === 'assinatura', 'A categoria está arquivada.');
  }
  if (d.operacaoId) {
    buscar(e.operacoes, d.operacaoId, 'Operação');
    exigir(d.escopo === 'operacional', 'Só lançamentos operacionais podem ter operação.');
  }
  if (d.gatewayId) {
    buscar(e.gateways, d.gatewayId, 'Gateway');
    exigir(d.origem === 'banco', 'Gateway só em lançamentos de banco.');
    exigir(d.tipo === 'receita' || d.tipo === 'despesa', 'Gateway só em ganho ou saque (gasto).');
  }

  let estado = e;
  let t: Transacao;
  const base = {
    id: op.id ?? ctx.novoId(),
    escopo: d.escopo,
    tipo: d.tipo,
    valor,
    data,
    categoriaId: d.categoriaId || undefined,
    operacaoId: d.operacaoId || undefined,
    gatewayId: d.gatewayId || undefined,
    diaOperacaoId: op.diaOperacaoId,
    assinaturaId: op.assinaturaId,
    vinculo: op.vinculo,
    importId: op.importId,
    descricao: d.descricao.trim().slice(0, 300),
    criadoEm: op.criadoEm ?? ctx.agora,
  };

  if (d.origem === 'banco') {
    exigir(d.contaId, 'Escolha um banco ou cartão.');
    const conta = buscar(e.contas, d.contaId, 'Conta');
    exigir(conta.ativa, 'A conta está arquivada.');
    t = { ...base, origem: 'banco', moeda: conta.moeda, contaId: conta.id };
  } else {
    exigir(d.cartaoId, 'Escolha um banco ou cartão.');
    exigir(d.tipo === 'despesa', 'Cartão só aceita despesas.');
    const cartao = buscar(e.cartoes, d.cartaoId, 'Cartão');
    exigir(cartao.ativo, 'O cartão está arquivado.');
    const disponivel = limiteDisponivel(cartao, e.faturas);
    if (!op.permitirEstouro && valor > disponivel) {
      falhar(`Limite insuficiente no ${cartao.nome}: disponível ${disponivel.toFixed(2).replace('.', ',')}.`);
    }
    const r = faturaParaCompra(e, cartao, data, ctx);
    estado = r.estado;
    t = { ...base, origem: 'cartao', moeda: 'BRL', cartaoId: cartao.id, faturaId: r.fatura.id };
  }

  const limpo = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)) as unknown as Transacao;
  return { estado: recalcular({ ...estado, transacoes: [...estado.transacoes, limpo] }), transacao: limpo };
}

/** Remove a transação e tudo que ela gerou; os derivados se recalculam (saldo, fatura, estoque). */
export function excluirTransacao(e: Estado, id: string, { interno = false } = {}): Estado {
  const t = buscar(e.transacoes, id, 'Lançamento');
  if (!interno) {
    exigir(t.vinculo !== 'diaReceita' && t.vinculo !== 'diaCusto', 'Este lançamento vem do diário da operação. Edite o dia para alterá-lo.');
  }
  if (t.faturaId && t.origem === 'cartao') {
    const f = buscar(e.faturas, t.faturaId, 'Fatura');
    exigir(f.status !== 'paga', 'A fatura desta compra já foi paga. Lance o crédito na próxima fatura.');
  }
  const movimentos = e.movimentos.filter((m) => m.transacaoId !== id);
  return recalcular({ ...e, transacoes: e.transacoes.filter((x) => x.id !== id), movimentos });
}

/** Edição = remoção + novo lançamento com o mesmo id (todas as validações se repetem). */
export function editarTransacao(e: Estado, id: string, d: DadosLancamento, ctx: Ctx): Estado {
  const t = buscar(e.transacoes, id, 'Lançamento');
  exigir(t.tipo === 'despesa' || t.tipo === 'receita', 'Transferências e ajustes não são editáveis; exclua e lance de novo.');
  exigir(!t.vinculo || t.vinculo === 'assinatura', 'Lançamento gerado por outro fluxo: edite na origem (diário, compra de insumo ou fatura).');
  const sem = excluirTransacao(e, id);
  return lancar(sem, d, ctx, { id: t.id, criadoEm: t.criadoEm, vinculo: t.vinculo, assinaturaId: t.assinaturaId, importId: t.importId }).estado;
}
