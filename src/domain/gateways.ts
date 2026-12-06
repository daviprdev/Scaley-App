/** Gateways de pagamento: cadastro e marcação de receitas por gateway. */
import type { Estado, Gateway } from '@/types/domain';
import { buscar, exigir, nome, trocar, valorPositivo, type Ctx } from './base';

export interface DadosGateway {
  nome: string;
  taxa?: number;
  observacao: string;
}

function validarTaxa(t: number | undefined): number | undefined {
  if (t === undefined || t === 0) return undefined;
  exigir(Number.isFinite(t) && t > 0 && t < 1, 'A taxa deve ser uma fração entre 0 e 1 (ex.: 0,15 = 15%).');
  return t;
}

export function criarGateway(e: Estado, d: DadosGateway, ctx: Ctx): Estado {
  const n = nome(d.nome, 'Nome', 60);
  exigir(!e.gateways.some((g) => g.nome.toLowerCase() === n.toLowerCase()), 'Já existe um gateway com esse nome.');
  const g: Gateway = { id: ctx.novoId(), nome: n, taxa: validarTaxa(d.taxa), ativo: true, observacao: d.observacao.trim().slice(0, 300) };
  return { ...e, gateways: [...e.gateways, g] };
}

export function editarGateway(e: Estado, d: DadosGateway & { id: string }): Estado {
  const g = buscar(e.gateways, d.id, 'Gateway');
  return { ...e, gateways: trocar(e.gateways, { ...g, nome: nome(d.nome, 'Nome', 60), taxa: validarTaxa(d.taxa), observacao: d.observacao.trim().slice(0, 300) }) };
}

export function definirGatewayAtivo(e: Estado, id: string, ativo: boolean): Estado {
  const g = buscar(e.gateways, id, 'Gateway');
  return { ...e, gateways: trocar(e.gateways, { ...g, ativo }) };
}

export function excluirGateway(e: Estado, id: string): Estado {
  buscar(e.gateways, id, 'Gateway');
  exigir(!e.transacoes.some((t) => t.gatewayId === id), 'Gateway com lançamentos não pode ser excluído. Arquive-o (desative).');
  return { ...e, gateways: e.gateways.filter((g) => g.id !== id) };
}

/** Marca (ou desmarca) uma receita como recebida por um gateway. Só receitas bancárias. */
export function definirGatewayDaReceita(e: Estado, transacaoId: string, gatewayId: string | null): Estado {
  const t = buscar(e.transacoes, transacaoId, 'Lançamento');
  exigir(t.tipo === 'receita' && t.origem === 'banco', 'Só ganhos em banco podem ter gateway.');
  if (gatewayId) buscar(e.gateways, gatewayId, 'Gateway');
  const limpo = { ...t, gatewayId: gatewayId ?? undefined };
  delete limpo.gatewayId;
  if (gatewayId) limpo.gatewayId = gatewayId;
  return { ...e, transacoes: trocar(e.transacoes, limpo) };
}

export interface ResumoGateway {
  gateway: Gateway;
  recebido: number;
  sacado: number;
  aSacar: number;
}

/**
 * Recebido × sacado por gateway: receitas marcadas com o gateway entram como "recebido";
 * retiradas marcadas (tipo 'ajuste' negativo com gateway, ou receita marcada como saque via
 * editarGatewayDaReceita) não existem — o saque é uma retirada: despesa/ajuste com gateway.
 * Regra adotada: marcar "sacado" = ajuste/transferência não; usamos transações do gateway:
 * receitas = recebido; retiradas (despesa com gateway) = sacado.
 */
export function resumoPorGateway(e: Estado, gatewayId: string): ResumoGateway | null {
  const gateway = e.gateways.find((g) => g.id === gatewayId);
  if (!gateway) return null;
  let recebido = 0;
  let sacado = 0;
  for (const t of e.transacoes) {
    if (t.gatewayId !== gatewayId) continue;
    if (t.tipo === 'receita') recebido = Math.round((recebido + t.valor) * 100) / 100;
    if (t.tipo === 'despesa' && t.moeda === 'BRL') sacado = Math.round((sacado + t.valor) * 100) / 100;
  }
  return { gateway, recebido, sacado, aSacar: Math.round((recebido - sacado) * 100) / 100 };
}

export function resumoTodosGateways(e: Estado): ResumoGateway[] {
  return e.gateways.map((g) => resumoPorGateway(e, g.id)!);
}

/** Valor de saque informado deve ser positivo; usado pela UI de marcar saque. */
export function valorSaque(v: number): number {
  return valorPositivo(v, 'Valor do saque');
}
