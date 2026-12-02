/**
 * Métricas de operação. Toda função é pura: recebe dados, devolve números.
 * Divisões por zero devolvem null — nunca "0%" que mente.
 */
import type { DataISO, DiaOperacao, MovimentoEstoque } from '@/types/domain';
import { dividir, media, somar } from './dinheiro';
import { naJanela } from './datas';

/** Dia já reduzido às grandezas que o motor precisa. */
export interface DiaEntrada {
  data: DataISO;
  contasCriadas: number;
  contasBanidas: number;
  receita: number;
  custoDireto: number;
  /** Σ (consumo × custoUnitário) dos insumos consumidos no dia. */
  custoConsumo: number;
}

export interface DiaCalculado extends DiaEntrada {
  contasAtivas: number;
  churn: number | null;
  custoDia: number;
  lucroDia: number;
  receitaPorContaViva: number | null;
  custoPorContaCriada: number | null;
  receitaAcum: number;
  custoAcum: number;
  lucroAcum: number;
  churnMedio7d: number | null;
  custoMedioConta7d: number | null;
  custoReposicaoDia: number | null;
  receitaLiquidaPosRepos: number | null;
}

export const JANELA_DIAS = 7;

/** Σ quantidade × custoUnitário dos movimentos de consumo de um dia de operação. */
export function custoConsumoDoDia(movimentos: readonly MovimentoEstoque[], diaOperacaoId: string): number {
  return somar(
    movimentos
      .filter((m) => m.tipo === 'consumo' && m.diaOperacaoId === diaOperacaoId)
      .map((m) => m.quantidade * m.custoUnitario),
  );
}

/** Converte os registros persistidos para a entrada do motor, ordenada por data. */
export function paraEntradas(dias: readonly DiaOperacao[], movimentos: readonly MovimentoEstoque[]): DiaEntrada[] {
  return [...dias]
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((d) => ({
      data: d.data,
      contasCriadas: d.contasCriadas,
      contasBanidas: d.contasBanidas,
      receita: d.receita,
      custoDireto: d.custoDireto,
      custoConsumo: custoConsumoDoDia(movimentos, d.id),
    }));
}

/** Soma dias de várias operações pela data (todas as grandezas são aditivas). */
export function consolidarDias(listas: readonly (readonly DiaEntrada[])[]): DiaEntrada[] {
  const porData = new Map<DataISO, DiaEntrada>();
  for (const lista of listas) {
    for (const d of lista) {
      const atual = porData.get(d.data);
      if (!atual) {
        porData.set(d.data, { ...d });
      } else {
        atual.contasCriadas += d.contasCriadas;
        atual.contasBanidas += d.contasBanidas;
        atual.receita = somar([atual.receita, d.receita]);
        atual.custoDireto = somar([atual.custoDireto, d.custoDireto]);
        atual.custoConsumo = somar([atual.custoConsumo, d.custoConsumo]);
      }
    }
  }
  return [...porData.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/** custoDia = custoDireto + Σ (consumo × custoUnitário) */
export function custoDia(d: Pick<DiaEntrada, 'custoDireto' | 'custoConsumo'>): number {
  return somar([d.custoDireto, d.custoConsumo]);
}

/** lucroDia = receita − custoDia */
export function lucroDia(receita: number, custo: number): number {
  return somar([receita, -custo]);
}

/** churn = banidas(dia) / contasAtivas(dia − 1); null se a base é 0. */
export function churn(banidas: number, ativasAnterior: number): number | null {
  if (ativasAnterior <= 0) return null;
  return banidas / ativasAnterior;
}

/** receita / contasAtivas; null se não há contas ativas. */
export function receitaPorContaViva(receita: number, ativas: number): number | null {
  if (ativas <= 0) return null;
  return receita / ativas;
}

/** custoDia / contasCriadas; null se nenhuma conta foi criada. */
export function custoPorContaCriada(custo: number, criadas: number): number | null {
  if (criadas <= 0) return null;
  return custo / criadas;
}

/** contasAtivas(dia) = Σ criadas até o dia − Σ banidas até o dia, para cada dia. */
export function contasAtivasSerie(dias: readonly Pick<DiaEntrada, 'contasCriadas' | 'contasBanidas'>[]): number[] {
  let acc = 0;
  return dias.map((d) => {
    acc += d.contasCriadas - d.contasBanidas;
    return acc;
  });
}

/** custoReposicaoDia = contasAtivas × churnMedio7d × custoMedioConta7d */
export function custoReposicao(
  contasAtivas: number,
  churnMedio: number | null,
  custoMedioConta: number | null,
): number | null {
  if (churnMedio === null) return null;
  if (churnMedio === 0) return 0;
  if (custoMedioConta === null) return null;
  return contasAtivas * churnMedio * custoMedioConta;
}

/**
 * Série completa de uma operação (ou consolidado), já ordenada por data.
 * Janelas de 7 dias são por calendário: (data − 7, data].
 */
export function serieOperacao(entradas: readonly DiaEntrada[]): DiaCalculado[] {
  const dias = [...entradas].sort((a, b) => a.data.localeCompare(b.data));
  const ativas = contasAtivasSerie(dias);
  const out: DiaCalculado[] = [];
  let receitaAcum = 0;
  let custoAcum = 0;

  dias.forEach((d, i) => {
    const ativasHoje = ativas[i] ?? 0;
    const ativasOntem = i === 0 ? 0 : (ativas[i - 1] ?? 0);
    const cDia = custoDia(d);
    receitaAcum = somar([receitaAcum, d.receita]);
    custoAcum = somar([custoAcum, cDia]);
    const ch = churn(d.contasBanidas, ativasOntem);

    const base: DiaCalculado = {
      ...d,
      contasAtivas: ativasHoje,
      churn: ch,
      custoDia: cDia,
      lucroDia: lucroDia(d.receita, cDia),
      receitaPorContaViva: receitaPorContaViva(d.receita, ativasHoje),
      custoPorContaCriada: custoPorContaCriada(cDia, d.contasCriadas),
      receitaAcum,
      custoAcum,
      lucroAcum: somar([receitaAcum, -custoAcum]),
      churnMedio7d: null,
      custoMedioConta7d: null,
      custoReposicaoDia: null,
      receitaLiquidaPosRepos: null,
    };
    out.push(base);

    const janela = out.filter((x) => naJanela(x.data, d.data, JANELA_DIAS));
    base.churnMedio7d = churnMedio(janela);
    base.custoMedioConta7d = custoMedioConta(janela);
    base.custoReposicaoDia = custoReposicao(ativasHoje, base.churnMedio7d, base.custoMedioConta7d);
    base.receitaLiquidaPosRepos = base.custoReposicaoDia === null ? null : d.receita - base.custoReposicaoDia;
  });
  return out;
}

/** Média dos churns com base > 0 (os null ficam de fora). */
export function churnMedio(dias: readonly Pick<DiaCalculado, 'churn'>[]): number | null {
  return media(dias.map((d) => d.churn).filter((c): c is number => c !== null));
}

/** custoAcum / contasCriadas no período; null se nenhuma conta criada. */
export function custoMedioConta(dias: readonly Pick<DiaCalculado, 'custoDia' | 'contasCriadas'>[]): number | null {
  const criadas = dias.reduce((s, d) => s + d.contasCriadas, 0);
  return dividir(somar(dias.map((d) => d.custoDia)), criadas);
}

/** roi = (receita − custo) / custo; null se custo 0. */
export function roi(receita: number, custo: number): number | null {
  return dividir(receita - custo, custo);
}

/** margem = lucro / receita; null se receita 0. */
export function margem(lucro: number, receita: number): number | null {
  return dividir(lucro, receita);
}

/** Primeiro dia em que receitaAcum ≥ custoAcum (com custo > 0), senão null. */
export function paybackDia(serie: readonly Pick<DiaCalculado, 'data' | 'receitaAcum' | 'custoAcum'>[]): DataISO | null {
  const d = serie.find((x) => x.custoAcum > 0 && x.receitaAcum >= x.custoAcum);
  return d ? d.data : null;
}

/**
 * contasMinimasEquilibrio = custoFixoDiario /
 *   (receitaPorContaVivaMedia − custoVariavelPorConta − churnMedio7d × custoMedioConta7d)
 * null se algum termo é desconhecido ou o denominador ≤ 0 (não há equilíbrio possível).
 */
export function contasMinimasEquilibrio(
  custoFixoDiario: number,
  receitaPorContaVivaMedia: number | null,
  custoVariavelPorConta: number | null,
  churnMedio7d: number | null,
  custoMedioConta7d: number | null,
): number | null {
  if (receitaPorContaVivaMedia === null || custoVariavelPorConta === null || churnMedio7d === null) return null;
  const repos = churnMedio7d === 0 ? 0 : custoMedioConta7d;
  if (repos === null) return null;
  const den = receitaPorContaVivaMedia - custoVariavelPorConta - churnMedio7d * repos;
  if (den <= 0) return null;
  return Math.ceil(custoFixoDiario / den);
}

export interface ResumoOperacao {
  diasOperados: number;
  ultimaData: DataISO | null;
  receitaAcum: number;
  custoAcum: number;
  lucroAcum: number;
  roiAcum: number | null;
  margemAcum: number | null;
  paybackDia: DataISO | null;
  contasAtivasAtual: number;
  custoPorContaViva: number | null;
  receitaPorContaVivaAcum: number | null;
  churnMedio7d: number | null;
  custoMedioConta7d: number | null;
  custoReposicaoDia: number | null;
  receitaLiquidaPosRepos: number | null;
  /** Média de receita por conta viva nos últimos 7 dias (dias com contas > 0). */
  receitaPorContaVivaMedia: number | null;
  /** Média de custo direto por conta viva por dia, nos últimos 7 dias. */
  custoVariavelPorConta: number | null;
  contasMinimasEquilibrio: number | null;
}

/** Resumo acumulado + indicadores de saúde no último dia lançado. */
export function resumoOperacao(serie: readonly DiaCalculado[], custoFixoDiario: number): ResumoOperacao {
  const ultimo = serie[serie.length - 1];
  if (!ultimo) {
    return {
      diasOperados: 0,
      ultimaData: null,
      receitaAcum: 0,
      custoAcum: 0,
      lucroAcum: 0,
      roiAcum: null,
      margemAcum: null,
      paybackDia: null,
      contasAtivasAtual: 0,
      custoPorContaViva: null,
      receitaPorContaVivaAcum: null,
      churnMedio7d: null,
      custoMedioConta7d: null,
      custoReposicaoDia: null,
      receitaLiquidaPosRepos: null,
      receitaPorContaVivaMedia: null,
      custoVariavelPorConta: null,
      contasMinimasEquilibrio: null,
    };
  }
  const janela = serie.filter((x) => naJanela(x.data, ultimo.data, JANELA_DIAS));
  const rpcMedia = media(janela.map((d) => d.receitaPorContaViva).filter((v): v is number => v !== null));
  const cvMedia = media(
    janela.filter((d) => d.contasAtivas > 0).map((d) => d.custoDireto / d.contasAtivas),
  );
  return {
    diasOperados: serie.length,
    ultimaData: ultimo.data,
    receitaAcum: ultimo.receitaAcum,
    custoAcum: ultimo.custoAcum,
    lucroAcum: ultimo.lucroAcum,
    roiAcum: roi(ultimo.receitaAcum, ultimo.custoAcum),
    margemAcum: margem(ultimo.lucroAcum, ultimo.receitaAcum),
    paybackDia: paybackDia(serie),
    contasAtivasAtual: ultimo.contasAtivas,
    custoPorContaViva: ultimo.contasAtivas > 0 ? ultimo.custoAcum / ultimo.contasAtivas : null,
    receitaPorContaVivaAcum: ultimo.contasAtivas > 0 ? ultimo.receitaAcum / ultimo.contasAtivas : null,
    churnMedio7d: ultimo.churnMedio7d,
    custoMedioConta7d: ultimo.custoMedioConta7d,
    custoReposicaoDia: ultimo.custoReposicaoDia,
    receitaLiquidaPosRepos: ultimo.receitaLiquidaPosRepos,
    receitaPorContaVivaMedia: rpcMedia,
    custoVariavelPorConta: cvMedia,
    contasMinimasEquilibrio: contasMinimasEquilibrio(
      custoFixoDiario,
      rpcMedia,
      cvMedia,
      ultimo.churnMedio7d,
      ultimo.custoMedioConta7d,
    ),
  };
}

export type CodigoAlerta = 'noOsso' | 'margemComprimida' | 'sugereMorta' | 'semPayback';

export interface Alerta {
  codigo: CodigoAlerta;
  rotulo: string;
  descricao: string;
}

export const LIMITES_ALERTA = {
  diasNoOsso: 3,
  margemComprimida: 0.8,
  roiMorta: -0.2,
  diasMinimosMorta: 5,
  diasSemPayback: 14,
} as const;

/** Sinais de alerta. Limites fixos pela especificação. */
export function alertasOperacao(serie: readonly DiaCalculado[], resumo: ResumoOperacao): Alerta[] {
  const out: Alerta[] = [];
  const ultimos = serie.slice(-LIMITES_ALERTA.diasNoOsso);
  if (
    ultimos.length === LIMITES_ALERTA.diasNoOsso &&
    ultimos.every((d) => d.receitaLiquidaPosRepos !== null && d.receitaLiquidaPosRepos < 0)
  ) {
    out.push({
      codigo: 'noOsso',
      rotulo: 'No osso',
      descricao: 'Receita líquida pós-reposição negativa nos 3 últimos dias lançados.',
    });
  }
  if (
    resumo.custoPorContaViva !== null &&
    resumo.receitaPorContaVivaAcum !== null &&
    resumo.receitaPorContaVivaAcum > 0 &&
    resumo.custoPorContaViva >= LIMITES_ALERTA.margemComprimida * resumo.receitaPorContaVivaAcum
  ) {
    out.push({
      codigo: 'margemComprimida',
      rotulo: 'Margem comprimida',
      descricao: 'Custo por conta viva ≥ 80% da receita acumulada por conta viva.',
    });
  }
  if (
    resumo.diasOperados >= LIMITES_ALERTA.diasMinimosMorta &&
    resumo.roiAcum !== null &&
    resumo.roiAcum < LIMITES_ALERTA.roiMorta
  ) {
    out.push({
      codigo: 'sugereMorta',
      rotulo: 'Sugere encerrar (morta)',
      descricao: 'ROI acumulado abaixo de −20% com 5 ou mais dias lançados.',
    });
  }
  if (resumo.diasOperados > LIMITES_ALERTA.diasSemPayback && resumo.paybackDia === null) {
    out.push({
      codigo: 'semPayback',
      rotulo: 'Sem payback',
      descricao: 'Receita acumulada ainda não cobriu o custo acumulado após 14 dias.',
    });
  }
  return out;
}

/** Verdadeiro/falso se há meta; null quando não há meta definida. */
export function atingiuMeta(receita: number, meta: number | null | undefined): boolean | null {
  if (meta === null || meta === undefined || meta <= 0) return null;
  return receita >= meta;
}

/** Contas ativas antes de um dia (para validar banidas ≤ ativas). */
export function contasAtivasAntesDe(
  dias: readonly Pick<DiaEntrada, 'data' | 'contasCriadas' | 'contasBanidas'>[],
  data: DataISO,
): number {
  return dias
    .filter((d) => d.data < data)
    .reduce((s, d) => s + d.contasCriadas - d.contasBanidas, 0);
}

/** Preview de um dia sendo editado, sem persistir. */
export function previewDia(
  diasOutros: readonly DiaEntrada[],
  rascunho: DiaEntrada,
): DiaCalculado | null {
  const serie = serieOperacao([...diasOutros.filter((d) => d.data !== rascunho.data), rascunho]);
  return serie.find((d) => d.data === rascunho.data) ?? null;
}

/** Primeira data em que as contas ativas ficariam negativas (banidas > ativas), ou null. */
export function primeiraDataContasNegativas(
  dias: readonly Pick<DiaEntrada, 'data' | 'contasCriadas' | 'contasBanidas'>[],
): DataISO | null {
  const ord = [...dias].sort((a, b) => a.data.localeCompare(b.data));
  const serie = contasAtivasSerie(ord);
  const i = serie.findIndex((v) => v < 0);
  return i === -1 ? null : (ord[i]?.data ?? null);
}
