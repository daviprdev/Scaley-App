/** Estado inicial limpo: só categorias e insumos-base. Nenhum dado fictício. */
import { VERSAO_ESTADO, type Estado, type Categoria, type Insumo } from '@/types/domain';
import type { Ctx } from './base';

const CORES = ['#8B93A1', '#7C8DB5', '#8AA39B', '#A59482', '#9B8BB0', '#A08A8A', '#8C9C7A'];

export function estadoInicial(ctx: Ctx): Estado {
  const cat = (nome: string, escopo: Categoria['escopo'], tipo: Categoria['tipo'], icone: string, i: number): Categoria => ({
    id: ctx.novoId(), nome, escopo, tipo, icone, cor: CORES[i % CORES.length]!,
  });
  const categorias: Categoria[] = [
    cat('Moradia', 'pessoal', 'fixo', '🏠', 0),
    cat('Mercado', 'pessoal', 'variavel', '🛒', 1),
    cat('Transporte', 'pessoal', 'variavel', '🚗', 2),
    cat('Saúde', 'pessoal', 'variavel', '💊', 3),
    cat('Lazer', 'pessoal', 'variavel', '🎬', 4),
    cat('Assinaturas pessoais', 'pessoal', 'fixo', '🔁', 5),
    cat('Outros', 'pessoal', 'variavel', '•', 6),
    cat('Proxy', 'operacional', 'variavel', '🌐', 0),
    cat('Gmail', 'operacional', 'variavel', '✉️', 1),
    cat('Perfil', 'operacional', 'variavel', '👤', 2),
    cat('Chip', 'operacional', 'variavel', '📶', 3),
    cat('Mão de obra', 'operacional', 'fixo', '🧑‍💻', 4),
    cat('Assinatura de ferramenta', 'operacional', 'fixo', '🧰', 5),
    cat('Outros', 'operacional', 'variavel', '•', 6),
  ];
  const ins = (nome: string, unidade: string): Insumo => ({
    id: ctx.novoId(), nome, unidade, custoUnitario: 0, estoqueAtual: 0, escopo: 'operacional',
  });
  const insumos = [ins('Proxy', 'GB'), ins('Gmail', 'unidade'), ins('Perfil', 'unidade'), ins('Chip', 'unidade')];

  return {
    versao: VERSAO_ESTADO,
    config: {
      id: 'config',
      moeda: 'BRL',
      cotacaoUsdt: 0,
      tema: 'escuro',
      acentoEscopo: 'operacional',
      bloqueioSegundos: 300,
      ultimoBackupEm: null,
      metaGlobal: null,
    },
    perfil: { nome: '', apelido: '', avatarEmoji: '🙂' },
    contas: [],
    cartoes: [],
    faturas: [],
    categorias,
    transacoes: [],
    assinaturas: [],
    insumos,
    movimentos: [],
    operacoes: [],
    dias: [],
    contasIg: [],
    gateways: [],
    simulacoes: [],
  };
}

/**
 * Versões antigas criavam uma "Operação exemplo" com 5 dias fictícios.
 * Remove esses dias (só os que não têm nada vinculado) e a operação, se ela ficar vazia.
 * Idempotente: sem dados de exemplo, devolve o mesmo estado.
 */
export const OBS_DIA_EXEMPLO = 'Dado fictício de exemplo';

export function removerDadosExemplo(e: Estado): { estado: Estado; removidos: number } {
  const ops = new Set(e.operacoes.filter((o) => o.nome === 'Operação exemplo' && o.cliente === 'Exemplo').map((o) => o.id));
  if (!ops.size) return { estado: e, removidos: 0 };
  const vinculados = new Set([
    ...e.transacoes.map((t) => t.diaOperacaoId),
    ...e.movimentos.map((m) => m.diaOperacaoId),
  ]);
  const remover = new Set(
    e.dias.filter((d) => ops.has(d.operacaoId) && d.observacao === OBS_DIA_EXEMPLO && !vinculados.has(d.id)).map((d) => d.id),
  );
  const dias = e.dias.filter((d) => !remover.has(d.id));
  const opsVazias = new Set(
    [...ops].filter(
      (id) => !dias.some((d) => d.operacaoId === id) && !e.contasIg.some((c) => c.operacaoId === id) && !e.transacoes.some((t) => t.operacaoId === id),
    ),
  );
  const removidos = remover.size + opsVazias.size;
  if (!removidos) return { estado: e, removidos: 0 };
  return { estado: { ...e, dias, operacoes: e.operacoes.filter((o) => !opsVazias.has(o.id)) }, removidos };
}

/** Zera todos os dados financeiros mantendo PIN (cofre), perfil e preferências. */
export function zerarDados(e: Estado, ctx: Ctx): Estado {
  const novo = estadoInicial(ctx);
  const { ultimaOrigem: _o, ultimaCategoria: _c, ...config } = e.config;
  return {
    ...novo,
    perfil: e.perfil,
    config: { ...config, notificacoes: config.notificacoes ? { ...config.notificacoes, ultimoResumo: null } : undefined },
  };
}
