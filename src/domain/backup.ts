/** Mesclagem de backup: une por id, mantendo o que já existe em caso de conflito. */
import type { Estado } from '@/types/domain';
import { recalcular } from './derivados';
import { verificarIntegridade } from './integridade';
import { falhar } from './base';

function unir<T extends { id: string }>(atual: readonly T[], novo: readonly T[]): T[] {
  const ids = new Set(atual.map((x) => x.id));
  return [...atual, ...novo.filter((x) => !ids.has(x.id))];
}

/**
 * Mescla `importado` em `atual`. Config e perfil ficam os atuais.
 * Dias importados que colidem (mesma operação e data, id diferente) são descartados com seus vínculos.
 * Se o resultado violar a integridade, nada é aplicado.
 */
export function mesclarEstados(atual: Estado, importado: Estado): { estado: Estado; descartados: number } {
  const chaves = new Set(atual.dias.map((d) => `${d.operacaoId}|${d.data}`));
  const idsAtuais = new Set(atual.dias.map((d) => d.id));
  const diasColidindo = new Set(
    importado.dias.filter((d) => !idsAtuais.has(d.id) && chaves.has(`${d.operacaoId}|${d.data}`)).map((d) => d.id),
  );
  const semColisao = {
    dias: importado.dias.filter((d) => !diasColidindo.has(d.id)),
    movimentos: importado.movimentos.filter((m) => !m.diaOperacaoId || !diasColidindo.has(m.diaOperacaoId)),
    transacoes: importado.transacoes.filter((t) => !t.diaOperacaoId || !diasColidindo.has(t.diaOperacaoId)),
  };
  const mesclado: Estado = {
    ...atual,
    contas: unir(atual.contas, importado.contas),
    cartoes: unir(atual.cartoes, importado.cartoes),
    faturas: unir(atual.faturas, importado.faturas),
    categorias: unir(atual.categorias, importado.categorias),
    transacoes: unir(atual.transacoes, semColisao.transacoes),
    assinaturas: unir(atual.assinaturas, importado.assinaturas),
    insumos: unir(atual.insumos, importado.insumos),
    movimentos: unir(atual.movimentos, semColisao.movimentos),
    operacoes: unir(atual.operacoes, importado.operacoes),
    dias: unir(atual.dias, semColisao.dias),
    contasIg: unir(atual.contasIg, importado.contasIg),
    gateways: unir(atual.gateways, importado.gateways),
    simulacoes: unir(atual.simulacoes, importado.simulacoes),
  };
  const erros = verificarIntegridade(mesclado);
  if (erros.length) falhar(`A mesclagem geraria inconsistências: ${erros.slice(0, 3).join('; ')}`);
  return { estado: recalcular(mesclado), descartados: diasColidindo.size };
}

/** Substituição: só depois de validar esquema e integridade. */
export function prepararSubstituicao(importado: Estado): Estado {
  const erros = verificarIntegridade(importado);
  if (erros.length) falhar(`Backup inconsistente: ${erros.slice(0, 3).join('; ')}`);
  return recalcular(importado);
}
