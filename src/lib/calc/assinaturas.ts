/** Recorrência de assinaturas e custo fixo diário. */
import type { Assinatura, Categoria, DataISO, Fatura, MesISO, Transacao } from '@/types/domain';
import { dataNoMes, intervaloMeses, mesDe, naJanela, somarDias, somarMeses } from './datas';
import { somar } from './dinheiro';
import { valorEmAberto } from './cartao';

/**
 * Ciclos 'YYYY-MM' que ainda precisam gerar lançamento: depois de ultimaGeracao (ou a partir do mês atual
 * se nunca gerou) até o mês corrente, apenas quando a data de vencimento já chegou. Idempotente por mês.
 */
export function ciclosPendentes(a: Pick<Assinatura, 'ativa' | 'ultimaGeracao' | 'diaVencimento'>, hoje: DataISO): MesISO[] {
  if (!a.ativa) return [];
  const atual = mesDe(hoje);
  const inicio = a.ultimaGeracao ? somarMeses(a.ultimaGeracao, 1) : atual;
  return intervaloMeses(inicio, atual).filter((m) => dataNoMes(m, a.diaVencimento) <= hoje);
}

/** Próximo vencimento ainda não gerado. */
export function proximoVencimentoAssinatura(
  a: Pick<Assinatura, 'ultimaGeracao' | 'diaVencimento'>,
  hoje: DataISO,
): DataISO {
  const atual = mesDe(hoje);
  const m = a.ultimaGeracao ? somarMeses(a.ultimaGeracao, 1) : atual;
  return dataNoMes(m < atual ? atual : m, a.diaVencimento);
}

export const DIAS_MES_COMERCIAL = 30;

/**
 * Custo direto fixo médio por dia: despesas operacionais em BRL de categorias 'fixo' nos últimos 30 dias,
 * excluindo as geradas por assinatura (que já entram pela outra parcela), ÷ 30.
 */
export function custoDiretoFixoMedio(
  transacoes: readonly Transacao[],
  categorias: readonly Categoria[],
  hoje: DataISO,
): number {
  const fixas = new Set(categorias.filter((c) => c.escopo === 'operacional' && c.tipo === 'fixo').map((c) => c.id));
  const total = somar(
    transacoes
      .filter(
        (t) =>
          t.tipo === 'despesa' &&
          t.escopo === 'operacional' &&
          t.moeda === 'BRL' &&
          t.vinculo !== 'assinatura' &&
          t.categoriaId !== undefined &&
          fixas.has(t.categoriaId) &&
          naJanela(t.data, hoje, DIAS_MES_COMERCIAL),
      )
      .map((t) => t.valor),
  );
  return total / DIAS_MES_COMERCIAL;
}

/** custoFixoDiario = Σ assinaturas operacionais ativas ÷ 30 + custo direto fixo médio */
export function custoFixoDiario(assinaturas: readonly Assinatura[], custoDiretoFixo: number): number {
  const mensal = somar(assinaturas.filter((a) => a.ativa && a.escopo === 'operacional').map((a) => a.valor));
  return mensal / DIAS_MES_COMERCIAL + custoDiretoFixo;
}

export interface Vencimento {
  tipo: 'assinatura' | 'fatura';
  refId: string;
  nome: string;
  data: DataISO;
  valor: number;
}

/**
 * Vencimentos de assinaturas ativas (até hoje + N dias) e de faturas não pagas
 * com vencimento até hoje + N dias (inclui as vencidas, que precisam de atenção).
 */
export function proximosVencimentos(
  assinaturas: readonly Assinatura[],
  faturas: readonly Fatura[],
  nomesCartao: ReadonlyMap<string, string>,
  hoje: DataISO,
  dias = 30,
  escopo?: Assinatura['escopo'],
): Vencimento[] {
  const ate = somarDias(hoje, dias);
  const out: Vencimento[] = [];
  for (const a of assinaturas) {
    if (!a.ativa || (escopo && a.escopo !== escopo)) continue;
    const d = proximoVencimentoAssinatura(a, hoje);
    if (d <= ate) out.push({ tipo: 'assinatura', refId: a.id, nome: a.nome, data: d, valor: a.valor });
  }
  for (const f of faturas) {
    if (f.status === 'paga') continue;
    const v = valorEmAberto(f);
    if (v <= 0 || f.dataVencimento > ate) continue;
    out.push({ tipo: 'fatura', refId: f.id, nome: `Fatura ${nomesCartao.get(f.cartaoId) ?? ''}`.trim(), data: f.dataVencimento, valor: v });
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}
