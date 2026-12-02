/** Estado inicial: categorias, insumos e uma operação fictícia de 5 dias para o app não abrir vazio. */
import { VERSAO_ESTADO, type Categoria, type DiaOperacao, type Estado, type Insumo } from '@/types/domain';
import { somarDias } from '@/lib/calc/datas';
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

  const opId = ctx.novoId();
  const inicio = somarDias(ctx.hoje, -4);
  const valores: [number, number, number, number][] = [
    [30, 2, 380, 450],
    [10, 6, 820, 160],
    [12, 7, 1100, 190],
    [8, 9, 950, 140],
    [15, 8, 1250, 220],
  ];
  const dias: DiaOperacao[] = valores.map(([c, b, r, k], i) => ({
    id: ctx.novoId(),
    operacaoId: opId,
    data: somarDias(inicio, i),
    contasCriadas: c,
    contasBanidas: b,
    receita: r,
    custoDireto: k,
    observacao: 'Dado fictício de exemplo',
    fechado: false,
  }));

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
    operacoes: [
      {
        id: opId,
        nome: 'Operação exemplo',
        cliente: 'Exemplo',
        nicho: 'hot',
        dataInicio: inicio,
        status: 'ativa',
        observacao: 'Dados fictícios para o app não abrir vazio. Exclua quando cadastrar a sua.',
      },
    ],
    dias,
    contasIg: [],
    simulacoes: [],
  };
}
