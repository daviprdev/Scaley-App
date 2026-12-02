/**
 * Visão de caixa unificada (pessoal + operação), em BRL.
 * Ganhos = receitas lançadas + receita de dias do diário que NÃO geraram lançamento no banco.
 * Gastos = despesas lançadas (banco e cartão) + custo direto de dias sem lançamento vinculado.
 * Consumo de insumo não entra: o dinheiro já saiu na compra. Assim nada conta duas vezes.
 */
import type { DataISO, DiaOperacao, MesISO, Moeda, Transacao } from '@/types/domain';
import { intervaloMeses, mesDe, somarDias, diferencaDias } from './datas';
import { somar } from './dinheiro';

export interface ResumoCaixa {
  ganhos: number;
  gastos: number;
  lucro: number;
}

function vinculos(transacoes: readonly Transacao[]) {
  const rec = new Set<string>();
  const cus = new Set<string>();
  for (const t of transacoes) {
    if (!t.diaOperacaoId) continue;
    if (t.vinculo === 'diaReceita') rec.add(t.diaOperacaoId);
    if (t.vinculo === 'diaCusto') cus.add(t.diaOperacaoId);
  }
  return { rec, cus };
}

/** Lançamentos de caixa (ganho/gasto) por data, já incluindo o diário sem vínculo. Só BRL. */
export function movimentosCaixa(
  transacoes: readonly Transacao[],
  dias: readonly DiaOperacao[],
  moeda: Moeda = 'BRL',
): { data: DataISO; ganho: number; gasto: number }[] {
  const out: { data: DataISO; ganho: number; gasto: number }[] = [];
  for (const t of transacoes) {
    if (t.moeda !== moeda) continue;
    if (t.tipo === 'receita') out.push({ data: t.data, ganho: t.valor, gasto: 0 });
    else if (t.tipo === 'despesa') out.push({ data: t.data, ganho: 0, gasto: t.valor });
  }
  if (moeda === 'BRL') {
    const { rec, cus } = vinculos(transacoes);
    for (const d of dias) {
      const ganho = rec.has(d.id) ? 0 : d.receita;
      const gasto = cus.has(d.id) ? 0 : d.custoDireto;
      if (ganho || gasto) out.push({ data: d.data, ganho, gasto });
    }
  }
  return out;
}

/** Ganhos, gastos e lucro no intervalo [de, ate]. */
export function resumoCaixa(
  transacoes: readonly Transacao[],
  dias: readonly DiaOperacao[],
  de: DataISO,
  ate: DataISO,
  moeda: Moeda = 'BRL',
): ResumoCaixa {
  const ms = movimentosCaixa(transacoes, dias, moeda).filter((m) => m.data >= de && m.data <= ate);
  const ganhos = somar(ms.map((m) => m.ganho));
  const gastos = somar(ms.map((m) => m.gasto));
  return { ganhos, gastos, lucro: somar([ganhos, -gastos]) };
}

export interface PontoCaixa extends ResumoCaixa {
  chave: string;
  lucroAcum: number;
}

/** Série por dia (intervalos de até 62 dias) ou por mês. */
export function serieCaixa(
  transacoes: readonly Transacao[],
  dias: readonly DiaOperacao[],
  de: DataISO,
  ate: DataISO,
): { granularidade: 'dia' | 'mes'; pontos: PontoCaixa[] } {
  const porDia = diferencaDias(de, ate) <= 62;
  const chaves: string[] = [];
  if (porDia) for (let d = de; d <= ate; d = somarDias(d, 1)) chaves.push(d);
  else chaves.push(...intervaloMeses(mesDe(de), mesDe(ate)));
  const mapa = new Map<string, { ganho: number[]; gasto: number[] }>(chaves.map((k) => [k, { ganho: [], gasto: [] }]));
  for (const m of movimentosCaixa(transacoes, dias)) {
    if (m.data < de || m.data > ate) continue;
    const b = mapa.get(porDia ? m.data : mesDe(m.data));
    if (!b) continue;
    b.ganho.push(m.ganho);
    b.gasto.push(m.gasto);
  }
  let acum = 0;
  const pontos = chaves.map((chave) => {
    const b = mapa.get(chave)!;
    const ganhos = somar(b.ganho);
    const gastos = somar(b.gasto);
    const lucro = somar([ganhos, -gastos]);
    acum = somar([acum, lucro]);
    return { chave, ganhos, gastos, lucro, lucroAcum: acum };
  });
  return { granularidade: porDia ? 'dia' : 'mes', pontos };
}

/** Primeira data com movimento de caixa (para o período "Total"), ou null. */
export function primeiraDataCaixa(transacoes: readonly Transacao[], dias: readonly DiaOperacao[]): DataISO | null {
  const ds = movimentosCaixa(transacoes, dias).map((m) => m.data).sort();
  return ds[0] ?? null;
}

export type Periodo = { tipo: 'mes'; mes: MesISO } | { tipo: 'ano'; ano: number } | { tipo: 'total' };

/** Intervalo de datas do período, limitado a hoje. */
export function intervaloDoPeriodo(p: Periodo, hoje: DataISO, inicioTotal: DataISO | null): { de: DataISO; ate: DataISO } {
  if (p.tipo === 'mes') {
    const de = `${p.mes}-01`;
    const fim = somarDias(`${nextMes(p.mes)}-01`, -1);
    return { de, ate: fim < hoje ? fim : hoje };
  }
  if (p.tipo === 'ano') {
    const fim = `${p.ano}-12-31`;
    return { de: `${p.ano}-01-01`, ate: fim < hoje ? fim : hoje };
  }
  return { de: inicioTotal && inicioTotal < hoje ? inicioTotal : hoje, ate: hoje };
}

function nextMes(m: MesISO): MesISO {
  const a = Number(m.slice(0, 4));
  const mm = Number(m.slice(5, 7));
  return mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`;
}

/**
 * Total estimado em BRL = saldo BRL + saldo USDT × cotação manual.
 * É uma estimativa (cotação digitada pelo usuário); null sem cotação.
 */
export function totalEstimadoBRL(saldoBRL: number, saldoUSDT: number, cotacao: number): number | null {
  if (!(cotacao > 0)) return saldoUSDT === 0 ? saldoBRL : null;
  return somar([saldoBRL, saldoUSDT * cotacao]);
}

/** O gasto acabou de passar do limite (antes ≤ limite < depois)? */
export function cruzouLimite(antes: number, depois: number, limite: number | null | undefined): boolean {
  if (limite === null || limite === undefined || !(limite > 0)) return false;
  return antes <= limite && depois > limite;
}

/** Gasto de hoje passou de `fator` × média diária? Só avisa com média > 0. */
export function acimaDaMedia(gastoHoje: number, mediaDiaria: number, fator = 2): boolean {
  return mediaDiaria > 0 && gastoHoje > mediaDiaria * fator;
}

/** Média diária de gastos (caixa unificado) nos últimos N dias, incluindo hoje. */
export function mediaGastoDiario(transacoes: readonly Transacao[], dias: readonly DiaOperacao[], hoje: DataISO, n = 30): number {
  return resumoCaixa(transacoes, dias, somarDias(hoje, -(n - 1)), hoje).gastos / n;
}
