/**
 * Visões: orquestram o motor de cálculo sobre o estado para cada tela.
 * Componentes só leem estes resultados; nenhuma conta é feita em JSX.
 */
import type { Categoria, DataISO, Escopo, Estado, Insumo, Operacao, Transacao } from '@/types/domain';
import {
  alertasOperacao, atingiuMeta, burnRate30d, consolidarDias, custoDiretoFixoMedio, custoFixoDiario, equivalenciaEstimada,
  estourosDeTeto, faturaAbertaAtual, gastoDoMes, gastoPorCategoriaNoMes, limiteDisponivel, mesDe, paraEntradas,
  proximosVencimentos, resumoOperacao, runwayDias, saldoConsolidado, serieOperacao, type Alerta, type DiaCalculado,
  type ResumoOperacao, type DiaEntrada, type ResumoCaixa, resumoCaixa, cruzouLimite, acimaDaMedia, serieCaixa, type Periodo,
  primeiraDataCaixa, intervaloDoPeriodo, mediaGastoDiario, totalEstimadoBRL, efeitoNoSaldo, emAbertoPorBancoPagador, saldoAposFaturas, contasAtivasAntesDe, custoDeConsumo, disponivelParaDia, podeConsumir, previewDia,
} from '@/lib/calc';
import { excluirTransacao } from '@/domain/financeiro';
import { dataLocal, diferencaDias, somarDias } from '@/lib/calc/datas';
import { moeda } from '@/lib/format';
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

/** Ganhos, gastos e lucro de um dia (visão de caixa unificada, BRL). */
export function resumoDoDia(e: Estado, dia: DataISO): ResumoCaixa {
  return resumoCaixa(e.transacoes, e.dias, dia, dia);
}

/**
 * Mensagens de alerta disparadas por uma mutação: compara gasto antes × depois
 * contra os limites configurados, tetos de categoria e a média dos últimos 30 dias.
 */
export function alertasDeGasto(antes: Estado, depois: Estado, hoje: DataISO): string[] {
  const n = depois.config.notificacoes;
  const out: string[] = [];
  const mostrar = n?.mostrarValores ?? true;
  const v = (x: number) => (mostrar ? ` (${moeda(x)})` : '');
  const diaA = resumoCaixa(antes.transacoes, antes.dias, hoje, hoje).gastos;
  const diaD = resumoCaixa(depois.transacoes, depois.dias, hoje, hoje).gastos;
  if (diaD <= diaA) return out;
  if (n && cruzouLimite(diaA, diaD, n.limiteGastoDia)) out.push(`Você passou do limite de gasto do dia${v(diaD)}.`);
  const mes = mesDe(hoje);
  const de = `${mes}-01`;
  const mesA = resumoCaixa(antes.transacoes, antes.dias, de, hoje).gastos;
  const mesD = resumoCaixa(depois.transacoes, depois.dias, de, hoje).gastos;
  if (n && cruzouLimite(mesA, mesD, n.limiteGastoMes)) out.push(`Você passou do limite de gasto do mês${v(mesD)}.`);
  if (n?.alertaAcimaMedia ?? true) {
    const media = burnRate30d(antes.transacoes, somarDias(hoje, -1));
    if (acimaDaMedia(diaD, media) && !acimaDaMedia(diaA, media)) out.push(`Gasto de hoje${v(diaD)} já passou do dobro da sua média diária${v(media)}.`);
  }
  if (n?.alertaTeto ?? true) {
    const ga = gastoPorCategoriaNoMes(antes.transacoes, mes, 'pessoal');
    const gd = gastoPorCategoriaNoMes(depois.transacoes, mes, 'pessoal');
    const oa = gastoPorCategoriaNoMes(antes.transacoes, mes, 'operacional');
    const od = gastoPorCategoriaNoMes(depois.transacoes, mes, 'operacional');
    for (const c of depois.categorias) {
      const [a, d] = c.escopo === 'pessoal' ? [ga, gd] : [oa, od];
      if (cruzouLimite(a.get(c.id) ?? 0, d.get(c.id) ?? 0, c.tetoMensal)) out.push(`Teto de ${c.nome} estourado neste mês${v(d.get(c.id) ?? 0)}.`);
    }
  }
  return out;
}

export interface VisaoInicio {
  globais: Globais;
  totalEstimado: number | null;
  hoje: ResumoCaixa;
  mediaGastoDia: number;
  gastoMes: number;
  periodo: { de: DataISO; ate: DataISO };
  lucroPeriodo: ResumoCaixa;
  lucroPeriodoUSDT: ResumoCaixa;
  serie: ReturnType<typeof serieCaixa>;
  anos: number[];
  operacional: VisaoOperacional | null;
  estouros: ReturnType<typeof estourosDeTeto>;
  vencimentos: ReturnType<typeof proximosVencimentos>;
  ultimas: Transacao[];
}

/** Painel inicial unificado (pessoal + operação). */
export function visaoInicio(e: Estado, hoje: DataISO, periodo: Periodo): VisaoInicio {
  const globais = visaoGlobais(e, hoje);
  const inicio = primeiraDataCaixa(e.transacoes, e.dias);
  const intervalo = intervaloDoPeriodo(periodo, hoje, inicio);
  const anoAtual = Number(hoje.slice(0, 4));
  const anoIni = inicio ? Number(inicio.slice(0, 4)) : anoAtual;
  const temOperacao = operacoesReais(e).some((o) => e.dias.some((d) => d.operacaoId === o.id));
  return {
    globais,
    totalEstimado: totalEstimadoBRL(globais.saldoBRL, globais.saldoUSDT, e.config.cotacaoUsdt),
    hoje: resumoCaixa(e.transacoes, e.dias, hoje, hoje),
    mediaGastoDia: mediaGastoDiario(e.transacoes, e.dias, hoje, 30),
    gastoMes: resumoCaixa(e.transacoes, e.dias, `${mesDe(hoje)}-01`, hoje).gastos,
    periodo: intervalo,
    lucroPeriodo: resumoCaixa(e.transacoes, e.dias, intervalo.de, intervalo.ate),
    lucroPeriodoUSDT: resumoCaixa(e.transacoes, [], intervalo.de, intervalo.ate, 'USDT'),
    serie: serieCaixa(e.transacoes, e.dias, intervalo.de, intervalo.ate),
    anos: Array.from({ length: anoAtual - Math.min(anoIni, anoAtual) + 1 }, (_, i) => anoAtual - i),
    operacional: temOperacao ? visaoOperacional(e, hoje) : null,
    estouros: [...estourosDoEscopo(e, hoje, 'pessoal'), ...estourosDoEscopo(e, hoje, 'operacional')],
    vencimentos: proximosVencimentos(e.assinaturas, e.faturas, new Map(e.cartoes.map((c) => [c.id, c.nome])), hoje, 30),
    ultimas: transacoesRecentes(e.transacoes, null, 8),
  };
}

/** Transações de uma conta (mais recentes primeiro) para a lista expansível de Bancos. */
export function transacoesDaConta(e: Estado, contaId: string): Transacao[] {
  return [...e.transacoes]
    .filter((t) => t.contaId === contaId || t.contaDestinoId === contaId)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
}

/** Efeito com sinal da transação nesta conta (para exibição). */
export function valorNaConta(t: Transacao, contaId: string): number {
  return efeitoNoSaldo(t, contaId);
}

/** Saldo do banco, faturas em aberto dos cartões que ele paga e o que sobra. */
export function visaoBancoComFaturas(e: Estado, contaId: string): { emAberto: number; sobra: number } {
  const c = e.contas.find((x) => x.id === contaId);
  const emAberto = emAbertoPorBancoPagador(e.cartoes, e.faturas, contaId);
  return { emAberto, sobra: saldoAposFaturas(c?.saldoAtual ?? 0, emAberto) };
}
