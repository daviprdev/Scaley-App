/** Operações, diário (dias de operação), contas IG e simulações salvas. */
import type {
  ContaIg, DataISO, DiaOperacao, EntradasSimulacao, Estado, MovimentoEstoque, Operacao, Simulacao, StatusOperacao, Transacao,
} from '@/types/domain';
import { paraEntradas, primeiraDataContasNegativas } from '@/lib/calc/operacao';
import { simular, validarEntradas } from '@/lib/calc/simulador';
import { recalcular } from './derivados';
import {
  buscar, dataValida, exigir, falhar, inteiroNaoNegativo, nome, trocar, valorNaoNegativo, valorPositivo, type Ctx,
} from './base';
import { excluirTransacao, lancar } from './financeiro';

/* ───────────── Operações ───────────── */

export interface DadosOperacao {
  nome: string;
  cliente: string;
  nicho: string;
  dataInicio: DataISO;
  dataFim?: DataISO;
  metaDiaria?: number;
  status: StatusOperacao;
  observacao: string;
}

function validarOperacao(d: DadosOperacao) {
  const dataInicio = dataValida(d.dataInicio, 'Data de início');
  const dataFim = d.dataFim ? dataValida(d.dataFim, 'Data de fim') : undefined;
  exigir(!dataFim || dataFim >= dataInicio, 'A data de fim é anterior ao início.');
  return {
    nome: nome(d.nome),
    cliente: d.cliente.trim().slice(0, 80),
    nicho: d.nicho.trim().slice(0, 80),
    dataInicio,
    dataFim,
    metaDiaria: d.metaDiaria ? valorPositivo(d.metaDiaria, 'Meta diária') : undefined,
    status: d.status,
    observacao: d.observacao.trim().slice(0, 1000),
  };
}

export function criarOperacao(e: Estado, d: DadosOperacao, ctx: Ctx): Estado {
  const op: Operacao = { id: ctx.novoId(), ...validarOperacao(d) };
  return { ...e, operacoes: [...e.operacoes, limpar(op)] };
}

export function editarOperacao(e: Estado, d: DadosOperacao & { id: string }): Estado {
  const op = buscar(e.operacoes, d.id, 'Operação');
  return { ...e, operacoes: trocar(e.operacoes, limpar({ ...op, ...validarOperacao(d) })) };
}

/** 'morta' e 'encerrada' continuam visíveis e somando histórico; só marcam o fim. */
export function mudarStatusOperacao(e: Estado, id: string, status: StatusOperacao, ctx: Ctx): Estado {
  const op = buscar(e.operacoes, id, 'Operação');
  const fim = status === 'morta' || status === 'encerrada' ? (op.dataFim ?? ctx.hoje) : status === 'ativa' ? undefined : op.dataFim;
  return { ...e, operacoes: trocar(e.operacoes, limpar({ ...op, status, dataFim: fim })) };
}

/** Exclusão explícita: remove dias, consumos e lançamentos do diário; desvincula os demais lançamentos. */
export function excluirOperacao(e: Estado, id: string): Estado {
  buscar(e.operacoes, id, 'Operação');
  const dias = new Set(e.dias.filter((d) => d.operacaoId === id).map((d) => d.id));
  const transacoes = e.transacoes
    .filter((t) => !(t.diaOperacaoId && dias.has(t.diaOperacaoId)))
    .map((t) => (t.operacaoId === id ? limpar({ ...t, operacaoId: undefined }) : t));
  return recalcular({
    ...e,
    operacoes: e.operacoes.filter((o) => o.id !== id),
    dias: e.dias.filter((d) => d.operacaoId !== id),
    movimentos: e.movimentos.filter((m) => !(m.diaOperacaoId && dias.has(m.diaOperacaoId))),
    contasIg: e.contasIg.filter((c) => c.operacaoId !== id),
    transacoes,
  });
}

/* ───────────── Diário ───────────── */

export interface ConsumoDia {
  insumoId: string;
  quantidade: number;
}

export interface DadosDia {
  id?: string;
  operacaoId: string;
  data: DataISO;
  contasCriadas: number;
  contasBanidas: number;
  receita: number;
  custoDireto: number;
  observacao: string;
  consumos: ConsumoDia[];
  /** Se informado, credita a receita do dia nesta conta (BRL). */
  contaReceitaId?: string;
  /** Se informado, debita o custo direto do dia desta conta (BRL). */
  contaCustoId?: string;
}

/** Cria ou substitui um dia. Único por operação + data; dia fechado exige reabrir. */
export function salvarDia(e: Estado, d: DadosDia, ctx: Ctx): { estado: Estado; dia: DiaOperacao } {
  const op = buscar(e.operacoes, d.operacaoId, 'Operação');
  const data = dataValida(d.data);
  const anterior = d.id ? buscar(e.dias, d.id, 'Dia') : undefined;
  if (anterior) {
    exigir(!anterior.fechado, 'Este dia está fechado. Reabra para editar.');
    exigir(anterior.operacaoId === op.id, 'O dia pertence a outra operação.');
  }
  const duplicado = e.dias.find((x) => x.operacaoId === op.id && x.data === data && x.id !== anterior?.id);
  exigir(!duplicado, `Já existe um lançamento de ${data.split('-').reverse().join('/')} nesta operação.`);

  const dia: DiaOperacao = {
    id: anterior?.id ?? ctx.novoId(),
    operacaoId: op.id,
    data,
    contasCriadas: inteiroNaoNegativo(d.contasCriadas, 'Contas criadas'),
    contasBanidas: inteiroNaoNegativo(d.contasBanidas, 'Contas banidas'),
    receita: valorNaoNegativo(d.receita, 'Receita'),
    custoDireto: valorNaoNegativo(d.custoDireto, 'Custo direto'),
    observacao: d.observacao.trim().slice(0, 1000),
    fechado: false,
  };

  // 1) desfaz o que o dia anterior tinha gerado (consumos e lançamentos de caixa)
  let estado: Estado = {
    ...e,
    movimentos: e.movimentos.filter((m) => m.diaOperacaoId !== dia.id),
    transacoes: e.transacoes.filter((t) => !(t.diaOperacaoId === dia.id && (t.vinculo === 'diaReceita' || t.vinculo === 'diaCusto'))),
    dias: anterior ? trocar(e.dias, dia) : [...e.dias, dia],
  };
  estado = recalcular(estado);

  // 2) banidas nunca podem passar das ativas, neste dia ou em qualquer dia seguinte
  const diasOp = estado.dias.filter((x) => x.operacaoId === op.id);
  const negativa = primeiraDataContasNegativas(paraEntradas(diasOp, []));
  if (negativa) falhar(`Banidas passariam das contas ativas em ${negativa.split('-').reverse().join('/')}.`);

  // 3) consumos de estoque, limitados ao disponível
  const novos: MovimentoEstoque[] = [];
  const somaPorInsumo = new Map<string, number>();
  for (const c of d.consumos) {
    if (!c.quantidade) continue;
    const ins = buscar(estado.insumos, c.insumoId, 'Insumo');
    exigir(Number.isFinite(c.quantidade) && c.quantidade > 0, `Consumo de ${ins.nome} inválido.`);
    const total = (somaPorInsumo.get(ins.id) ?? 0) + c.quantidade;
    exigir(total <= ins.estoqueAtual + 1e-9, `Consumo de ${ins.nome} (${total}) passa do estoque (${ins.estoqueAtual} ${ins.unidade}).`);
    somaPorInsumo.set(ins.id, total);
    novos.push({
      id: ctx.novoId(),
      insumoId: ins.id,
      tipo: 'consumo',
      quantidade: Math.round(c.quantidade * 10_000) / 10_000,
      custoUnitario: ins.custoUnitario,
      data,
      diaOperacaoId: dia.id,
      criadoEm: ctx.agora,
    });
  }
  estado = recalcular({ ...estado, movimentos: [...estado.movimentos, ...novos] });

  // 4) lançamentos de caixa opcionais (só BRL: as métricas do diário são em reais)
  const caixa = (contaId: string | undefined, tipo: 'receita' | 'despesa', valor: number, vinculo: Transacao['vinculo']) => {
    if (!contaId || valor <= 0) return;
    const conta = buscar(estado.contas, contaId, 'Conta');
    exigir(conta.moeda === 'BRL', 'Use uma conta BRL para o caixa do diário.');
    estado = lancar(
      estado,
      {
        escopo: 'operacional',
        tipo,
        valor,
        data,
        origem: 'banco',
        contaId,
        operacaoId: op.id,
        descricao: `${tipo === 'receita' ? 'Receita' : 'Custo direto'} ${op.nome} ${data.split('-').reverse().join('/')}`,
      },
      ctx,
      { vinculo, diaOperacaoId: dia.id },
    ).estado;
  };
  caixa(d.contaReceitaId, 'receita', dia.receita, 'diaReceita');
  caixa(d.contaCustoId, 'despesa', dia.custoDireto, 'diaCusto');

  return { estado, dia };
}

export function definirDiaFechado(e: Estado, id: string, fechado: boolean): Estado {
  const d = buscar(e.dias, id, 'Dia');
  return { ...e, dias: trocar(e.dias, { ...d, fechado }) };
}

export function excluirDia(e: Estado, id: string): Estado {
  const d = buscar(e.dias, id, 'Dia');
  exigir(!d.fechado, 'Este dia está fechado. Reabra para excluir.');
  let estado: Estado = { ...e, dias: e.dias.filter((x) => x.id !== id), movimentos: e.movimentos.filter((m) => m.diaOperacaoId !== id) };
  for (const t of e.transacoes.filter((x) => x.diaOperacaoId === id)) {
    estado = excluirTransacao(estado, t.id, { interno: true });
  }
  estado = recalcular(estado);
  const negativa = primeiraDataContasNegativas(paraEntradas(estado.dias.filter((x) => x.operacaoId === d.operacaoId), []));
  if (negativa) falhar(`Sem este dia, as banidas passariam das ativas em ${negativa.split('-').reverse().join('/')}.`);
  return estado;
}

/* ───────────── Contas IG (opcional) ───────────── */

export function criarContaIg(e: Estado, d: { operacaoId: string; handle: string; criadaEm: DataISO }, ctx: Ctx): Estado {
  buscar(e.operacoes, d.operacaoId, 'Operação');
  const handle = nome(d.handle.replace(/^@/, ''), 'Handle', 60);
  exigir(!e.contasIg.some((c) => c.operacaoId === d.operacaoId && c.handle === handle), 'Handle já cadastrado nesta operação.');
  const c: ContaIg = { id: ctx.novoId(), operacaoId: d.operacaoId, handle, status: 'ativa', criadaEm: dataValida(d.criadaEm) };
  return { ...e, contasIg: [...e.contasIg, c] };
}

export function mudarStatusContaIg(e: Estado, id: string, status: ContaIg['status'], ctx: Ctx): Estado {
  const c = buscar(e.contasIg, id, 'Conta IG');
  return { ...e, contasIg: trocar(e.contasIg, limpar({ ...c, status, banidaEm: status === 'banida' ? (c.banidaEm ?? ctx.hoje) : undefined })) };
}

export function excluirContaIg(e: Estado, id: string): Estado {
  buscar(e.contasIg, id, 'Conta IG');
  return { ...e, contasIg: e.contasIg.filter((c) => c.id !== id) };
}

/* ───────────── Simulações ───────────── */

export function salvarSimulacao(e: Estado, d: { nome: string; entradas: EntradasSimulacao }, ctx: Ctx): Estado {
  const erros = validarEntradas(d.entradas);
  exigir(erros.length === 0, erros.join(' '));
  const r = simular(d.entradas);
  const s: Simulacao = {
    id: ctx.novoId(),
    nome: nome(d.nome),
    criadaEm: ctx.agora,
    entradas: { ...d.entradas },
    saidas: {
      roiProjetado: r.roiProjetado,
      pontoPrejuizo: r.pontoPrejuizo,
      contasMinimasEquilibrio: r.contasMinimasEquilibrio,
      lucroTotal: Math.round(r.lucroTotal * 100) / 100,
    },
  };
  return { ...e, simulacoes: [...e.simulacoes, s] };
}

export function excluirSimulacao(e: Estado, id: string): Estado {
  buscar(e.simulacoes, id, 'Simulação');
  return { ...e, simulacoes: e.simulacoes.filter((s) => s.id !== id) };
}

/** Remove chaves com undefined (o esquema não aceita campos presentes com undefined no JSON). */
function limpar<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}
