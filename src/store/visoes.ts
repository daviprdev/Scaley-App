/**
 * Visões: orquestram o motor de cálculo sobre o estado para cada tela.
 * Componentes só leem estes resultados; nenhuma conta é feita em JSX.
 */
import type { Categoria, DataISO, Escopo, Estado, Insumo, Operacao, Transacao } from '@/types/domain';
import {
  alertasOperacao, atingiuMeta, burnRate30d, consolidarDias, custoDiretoFixoMedio, custoFixoDiario, equivalenciaEstimada,
  estourosDeTeto, faturaAbertaAtual, gastoDoMes, gastoPorCategoriaNoMes, limiteDisponivel, mesDe, paraEntradas,
  proximosVencimentos, resumoOperacao, runwayDias, saldoConsolidado, serieOperacao, type Alerta, type DiaCalculado,
  type ResumoOperacao, type DiaEntrada, contasAtivasAntesDe, custoDeConsumo, disponivelParaDia, podeConsumir, previewDia,
} from '@/lib/calc';
import { excluirTransacao } from '@/domain/financeiro';
import { dataLocal, diferencaDias } from '@/lib/calc/datas';
import { DIAS_AVISO_BACKUP } from '@/lib/backup';

export interface Globais {
  saldoBRL: number;
  saldoUSDT: number;
  equivalenciaUSDT: number | null;
  burn: number;
  runway: number | null;
  custoFixoDiario: number;
}

export function visaoGlobais(e: Estado, hoje: DataISO): Globais {
  const saldoBRL = saldoConsolidado(e.contas, 'BRL');
  const saldoUSDT = saldoConsolidado(e.contas, 'USDT');
  const burn = burnRate30d(e.transacoes, hoje);
  return {
    saldoBRL,
    saldoUSDT,
    equivalenciaUSDT: equivalenciaEstimada(saldoUSDT, e.config.cotacaoUsdt),
    burn,
    runway: runwayDias(saldoBRL, burn),
    custoFixoDiario: custoFixoDiario(e.assinaturas, custoDiretoFixoMedio(e.transacoes, e.categorias, hoje)),
  };
}

export interface VisaoOperacao {
  operacao: Operacao;
  serie: DiaCalculado[];
  resumo: ResumoOperacao;
  alertas: Alerta[];
}

export function visaoOperacao(e: Estado, op: Operacao, custoFixo: number): VisaoOperacao {
  const serie = serieOperacao(paraEntradas(e.dias.filter((d) => d.operacaoId === op.id), e.movimentos));
  const resumo = resumoOperacao(serie, custoFixo);
  return { operacao: op, serie, resumo, alertas: alertasOperacao(serie, resumo) };
}

/** Operações reais (simuladas ficam fora do consolidado; mortas continuam somando histórico). */
export function operacoesReais(e: Estado): Operacao[] {
  return e.operacoes.filter((o) => o.status !== 'simulada');
}

export interface VisaoOperacional {
  globais: Globais;
  serie: DiaCalculado[];
  resumo: ResumoOperacao;
  alertas: Alerta[];
  /** Dia de referência: hoje, se lançado; senão o último dia lançado até hoje. */
  diaRef: DiaCalculado | null;
  diaRefEhHoje: boolean;
  metaAtingida: boolean | null;
  operacoes: VisaoOperacao[];
}

export function visaoOperacional(e: Estado, hoje: DataISO): VisaoOperacional {
  const globais = visaoGlobais(e, hoje);
  const reais = operacoesReais(e);
  const porOp = reais.map((o) => paraEntradas(e.dias.filter((d) => d.operacaoId === o.id), e.movimentos));
  const serie = serieOperacao(consolidarDias(porOp));
  const resumo = resumoOperacao(serie, globais.custoFixoDiario);
  const ate = serie.filter((d) => d.data <= hoje);
  const diaRef = ate[ate.length - 1] ?? null;
  return {
    globais,
    serie,
    resumo,
    alertas: alertasOperacao(serie, resumo),
    diaRef,
    diaRefEhHoje: diaRef?.data === hoje,
    metaAtingida: diaRef ? atingiuMeta(diaRef.receita, e.config.metaGlobal) : null,
    operacoes: e.operacoes.map((o) => visaoOperacao(e, o, globais.custoFixoDiario)),
  };
}

export interface VisaoPessoal {
  globais: Globais;
  gastoMes: number;
  gastoMesUSDT: number;
  estouros: ReturnType<typeof estourosDeTeto>;
  vencimentos: ReturnType<typeof proximosVencimentos>;
  ultimas: Transacao[];
}

export function visaoPessoal(e: Estado, hoje: DataISO): VisaoPessoal {
  const mes = mesDe(hoje);
  return {
    globais: visaoGlobais(e, hoje),
    gastoMes: gastoDoMes(e.transacoes, mes, 'pessoal'),
    gastoMesUSDT: gastoDoMes(e.transacoes, mes, 'pessoal', 'USDT'),
    estouros: estourosDeTeto(
      e.categorias.filter((c) => c.escopo === 'pessoal'),
      gastoPorCategoriaNoMes(e.transacoes, mes, 'pessoal'),
    ),
    vencimentos: proximosVencimentos(e.assinaturas, e.faturas, new Map(e.cartoes.map((c) => [c.id, c.nome])), hoje, 30, 'pessoal'),
    ultimas: transacoesRecentes(e.transacoes, 'pessoal', 8),
  };
}

export function estourosDoEscopo(e: Estado, hoje: DataISO, escopo: Escopo) {
  return estourosDeTeto(
    e.categorias.filter((c) => c.escopo === escopo),
    gastoPorCategoriaNoMes(e.transacoes, mesDe(hoje), escopo),
  );
}

export function transacoesRecentes(ts: readonly Transacao[], escopo: Escopo | null, n: number): Transacao[] {
  return [...ts]
    .filter((t) => !escopo || t.escopo === escopo)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
    .slice(0, n);
}

export interface VisaoCartao {
  disponivel: number;
  aberta: ReturnType<typeof faturaAbertaAtual>;
}

export function visaoCartao(e: Estado, cartaoId: string): VisaoCartao {
  const c = e.cartoes.find((x) => x.id === cartaoId);
  return {
    disponivel: c ? limiteDisponivel(c, e.faturas) : 0,
    aberta: faturaAbertaAtual(cartaoId, e.faturas),
  };
}

/** Gasto do mês na categoria, ignorando opcionalmente o lançamento em edição (alerta de teto). */
export function gastoCategoriaNoMes(e: Estado, categoria: Categoria, data: DataISO, ignorarId?: string): number {
  const ts = ignorarId ? e.transacoes.filter((t) => t.id !== ignorarId) : e.transacoes;
  return gastoPorCategoriaNoMes(ts, mesDe(data), categoria.escopo).get(categoria.id) ?? 0;
}

/** Limite disponível do cartão, devolvendo o valor do lançamento em edição (como se já tivesse sido estornado). */
export function disponivelParaLancamento(e: Estado, cartaoId: string, ignorarId?: string): number {
  if (ignorarId && e.transacoes.some((t) => t.id === ignorarId && t.cartaoId === cartaoId)) {
    try {
      return visaoCartao(excluirTransacao(e, ignorarId), cartaoId).disponivel;
    } catch {
      return visaoCartao(e, cartaoId).disponivel;
    }
  }
  return visaoCartao(e, cartaoId).disponivel;
}

export function mapaPorId<T extends { id: string }>(l: readonly T[]): Map<string, T> {
  return new Map(l.map((x) => [x.id, x]));
}

/** Dias desde o último backup (null se nunca fez). */
export function diasDesdeBackup(e: Estado, hoje: DataISO): number | null {
  const u = e.config.ultimoBackupEm;
  if (!u) return null;
  return diferencaDias(dataLocal(new Date(u)), hoje);
}

export function precisaAvisoBackup(e: Estado, hoje: DataISO): boolean {
  const d = diasDesdeBackup(e, hoje);
  return d === null || d > DIAS_AVISO_BACKUP;
}

/** Valor com sinal para exibição: despesa −, receita +, ajuste com o próprio delta, transferência neutra. */
export function valorAssinado(t: Transacao): number {
  if (t.tipo === 'despesa') return -t.valor;
  return t.valor;
}

export function rotuloOrigem(
  t: Transacao,
  contas: ReadonlyMap<string, { nome: string }>,
  cartoes: ReadonlyMap<string, { nome: string }>,
): string {
  if (t.tipo === 'transferencia' && t.vinculo !== 'pagamentoFatura') {
    return `${contas.get(t.contaId ?? '')?.nome ?? '?'} → ${contas.get(t.contaDestinoId ?? '')?.nome ?? '?'}`;
  }
  if (t.vinculo === 'pagamentoFatura') return `${contas.get(t.contaId ?? '')?.nome ?? '?'} → ${cartoes.get(t.cartaoId ?? '')?.nome ?? 'cartão'}`;
  return t.origem === 'banco' ? (contas.get(t.contaId ?? '')?.nome ?? '?') : (cartoes.get(t.cartaoId ?? '')?.nome ?? '?');
}

/** Dias da operação como entrada do motor. */
export function entradasDaOperacao(e: Estado, operacaoId: string): DiaEntrada[] {
  return paraEntradas(e.dias.filter((d) => d.operacaoId === operacaoId), e.movimentos);
}

/** Estoque que um dia (novo ou em edição) pode consumir. */
export function disponivelInsumoParaDia(e: Estado, insumo: Insumo, diaId?: string): number {
  const ja = diaId
    ? e.movimentos.filter((m) => m.insumoId === insumo.id && m.tipo === 'consumo' && m.diaOperacaoId === diaId).reduce((s, m) => s + m.quantidade, 0)
    : 0;
  return disponivelParaDia(insumo.estoqueAtual, ja);
}

export interface RascunhoDia {
  data: DataISO;
  contasCriadas: number;
  contasBanidas: number;
  receita: number;
  custoDireto: number;
  consumos: { insumoId: string; quantidade: number }[];
}

export interface PreviewDia {
  dia: DiaCalculado | null;
  custoConsumo: number;
  ativasAntes: number;
  erroBanidas: string | null;
  errosConsumo: Record<string, string>;
}

/** Impacto do dia nas métricas antes de salvar (sem persistir nada). */
export function previewDiaOperacao(e: Estado, operacaoId: string, r: RascunhoDia, diaId?: string): PreviewDia {
  const outros = entradasDaOperacao(e, operacaoId).filter((d) => d.data !== r.data);
  const itens = r.consumos
    .filter((c) => c.quantidade > 0)
    .map((c) => ({ quantidade: c.quantidade, custoUnitario: e.insumos.find((i) => i.id === c.insumoId)?.custoUnitario ?? 0 }));
  const cConsumo = custoDeConsumo(itens);
  const ativasAntes = contasAtivasAntesDe(outros, r.data);
  const errosConsumo: Record<string, string> = {};
  for (const c of r.consumos) {
    const ins = e.insumos.find((i) => i.id === c.insumoId);
    if (!ins || !c.quantidade) continue;
    const disp = disponivelInsumoParaDia(e, ins, diaId);
    if (!podeConsumir(disp, c.quantidade)) errosConsumo[c.insumoId] = `Máximo ${disp} ${ins.unidade}`;
  }
  const limite = ativasAntes + r.contasCriadas;
  return {
    dia: previewDia(outros, { data: r.data, contasCriadas: r.contasCriadas, contasBanidas: r.contasBanidas, receita: r.receita, custoDireto: r.custoDireto, custoConsumo: cConsumo }),
    custoConsumo: cConsumo,
    ativasAntes,
    erroBanidas: r.contasBanidas > limite ? `Banidas (${r.contasBanidas}) passam das ativas disponíveis (${limite}).` : null,
    errosConsumo,
  };
}

/** Consumo e custo por insumo dentro de uma operação. */
export function consumoPorInsumo(e: Estado, operacaoId: string): { insumo: Insumo; quantidade: number; custo: number }[] {
  const dias = new Set(e.dias.filter((d) => d.operacaoId === operacaoId).map((d) => d.id));
  return e.insumos
    .map((insumo) => {
      const movs = e.movimentos.filter((m) => m.insumoId === insumo.id && m.tipo === 'consumo' && m.diaOperacaoId && dias.has(m.diaOperacaoId));
      return { insumo, quantidade: movs.reduce((s, m) => s + m.quantidade, 0), custo: custoDeConsumo(movs) };
    })
    .filter((x) => x.quantidade > 0);
}
