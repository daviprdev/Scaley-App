/** Esquema completo do estado persistido. */
import { VERSAO_ESTADO, type Estado } from '@/types/domain';
import { ehDataISO, ehMesISO } from '@/lib/calc/datas';
import { anulavel, bool, lista, literal, num, obj, opcional, registro, str, um, type Validador } from './validador';

const id = str({ min: 1, max: 64 });
const texto = (max = 500) => str({ max });
const data: Validador = (v, c) => (typeof v === 'string' && ehDataISO(v) ? [] : [`${c}: data inválida (AAAA-MM-DD)`]);
const mes: Validador = (v, c) => (typeof v === 'string' && ehMesISO(v) ? [] : [`${c}: mês inválido (AAAA-MM)`]);
const instante = str({ min: 10, max: 40 });
const valor = num({ min: -1e12, max: 1e12 });
const naoNeg = num({ min: 0, max: 1e12 });
const dia = num({ inteiro: true, min: 1, max: 31 });
const escopo = um('pessoal', 'operacional');
const moeda = um('BRL', 'USDT');
const origem = um('banco', 'cartao');

const config = obj({
  id: literal('config'),
  moeda: literal('BRL'),
  cotacaoUsdt: naoNeg,
  tema: um('escuro', 'claro'),
  acentoEscopo: escopo,
  bloqueioSegundos: num({ inteiro: true, min: 15, max: 86_400 }),
  ultimoBackupEm: anulavel(instante),
  metaGlobal: anulavel(naoNeg),
  supabaseUrl: opcional(texto(300)),
  supabaseAnonKey: opcional(texto(2000)),
  sync: opcional(
    obj({
      usuario: str({ min: 1, max: 100 }),
      senha: str({ min: 8, max: 200 }),
      ultimaSync: anulavel(instante),
    }),
  ),
  ultimaOrigem: opcional(obj({ tipo: origem, id })),
  ultimaCategoria: opcional(registro(id)),
  notificacoes: opcional(
    obj({
      ativas: bool, resumoDiario: bool, horaResumo: str({ padrao: /^\d{2}:\d{2}$/ }),
      limiteGastoDia: anulavel(naoNeg), limiteGastoMes: anulavel(naoNeg),
      alertaTeto: bool, alertaAcimaMedia: bool, mostrarValores: bool, ultimoResumo: anulavel(data),
    }),
  ),
});

const perfil = obj({ nome: texto(80), apelido: texto(40), avatarEmoji: texto(16) });

const conta = obj({
  id, nome: str({ min: 1, max: 80 }), tipo: um('corrente', 'digital', 'poupanca', 'carteiraCripto'), moeda,
  saldoInicial: valor, saldoAtual: valor, cor: texto(32), ativa: bool, ordem: num({ inteiro: true }),
});

const cartao = obj({
  id, nome: str({ min: 1, max: 80 }), bancoPagadorId: id, limite: naoNeg, diaFechamento: dia, diaVencimento: dia, ativo: bool,
});

const fatura = obj({
  id, cartaoId: id, ciclo: mes, total: naoNeg, status: um('aberta', 'fechada', 'paga', 'parcial'),
  dataFechamento: data, dataVencimento: data, bancoDebitoId: opcional(id), valorPago: naoNeg,
});

const categoria = obj({
  id, nome: str({ min: 1, max: 60 }), escopo, tipo: um('fixo', 'variavel'), cor: texto(32), icone: texto(16),
  tetoMensal: opcional(naoNeg), arquivada: opcional(bool),
});

const transacao = obj({
  id, escopo, tipo: um('despesa', 'receita', 'transferencia', 'ajuste'), valor, moeda, data,
  categoriaId: opcional(id), origem, contaId: opcional(id), contaDestinoId: opcional(id), cartaoId: opcional(id),
  faturaId: opcional(id), operacaoId: opcional(id), diaOperacaoId: opcional(id), assinaturaId: opcional(id),
  gatewayId: opcional(id),
  vinculo: opcional(um('pagamentoFatura', 'diaReceita', 'diaCusto', 'compraInsumo', 'assinatura')),
  importId: opcional(texto(400)),
  descricao: texto(300), criadoEm: instante,
});

const assinatura = obj({
  id, nome: str({ min: 1, max: 80 }), valor: num({ positivo: true, max: 1e12 }), escopo, categoriaId: id,
  diaVencimento: dia, origemPagamento: obj({ tipo: origem, id }), ativa: bool, ultimaGeracao: anulavel(mes),
});

const insumo = obj({
  id, nome: str({ min: 1, max: 60 }), unidade: str({ min: 1, max: 20 }), custoUnitario: naoNeg,
  estoqueAtual: num({ min: -1e12, max: 1e12 }), escopo,
});

const movimento = obj({
  id, insumoId: id, tipo: um('compra', 'consumo', 'ajuste'), quantidade: valor, custoUnitario: naoNeg, data,
  transacaoId: opcional(id), diaOperacaoId: opcional(id), motivo: opcional(texto(200)), criadoEm: instante,
});

const gateway = obj({
  id, nome: str({ min: 1, max: 60 }), taxa: opcional(num({ min: 0, max: 1 })), ativo: bool, observacao: texto(300),
});

const operacao = obj({
  id, nome: str({ min: 1, max: 80 }), cliente: texto(80), nicho: texto(80), dataInicio: data, dataFim: opcional(data),
  metaDiaria: opcional(naoNeg), status: um('simulada', 'ativa', 'pausada', 'encerrada', 'morta'), observacao: texto(1000),
});

const diaOperacao = obj({
  id, operacaoId: id, data, contasCriadas: num({ inteiro: true, min: 0, max: 1e7 }),
  contasBanidas: num({ inteiro: true, min: 0, max: 1e7 }), receita: naoNeg, custoDireto: naoNeg, observacao: texto(1000), fechado: bool,
});

const contaIg = obj({
  id, operacaoId: id, handle: str({ min: 1, max: 60 }), status: um('ativa', 'banida', 'pausada'), criadaEm: data, banidaEm: opcional(data),
});

const simulacao = obj({
  id, nome: str({ min: 1, max: 80 }), criadaEm: instante,
  entradas: obj({
    contasIniciais: naoNeg, custoPorConta: naoNeg, churnDiario: num({ min: 0, max: 1 }), receitaPorContaDia: naoNeg,
    custoFixoDiario: naoNeg, dias: num({ inteiro: true, min: 1, max: 730 }),
  }),
  saidas: obj({ roiProjetado: anulavel(valor), pontoPrejuizo: anulavel(num()), contasMinimasEquilibrio: anulavel(num()), lucroTotal: valor }),
});

export const esquemaEstado = obj({
  versao: literal(VERSAO_ESTADO),
  config, perfil,
  contas: lista(conta), cartoes: lista(cartao), faturas: lista(fatura), categorias: lista(categoria),
  transacoes: lista(transacao), assinaturas: lista(assinatura), insumos: lista(insumo), movimentos: lista(movimento),
  operacoes: lista(operacao), dias: lista(diaOperacao), contasIg: lista(contaIg), gateways: lista(gateway), simulacoes: lista(simulacao),
});

export type ResultadoValidacao = { ok: true; estado: Estado } | { ok: false; erros: string[] };

/** Migrações: versões antigas sem gateways ganham a lista vazia. */
export function migrar(bruto: unknown): unknown {
  if (bruto && typeof bruto === 'object' && !Array.isArray(bruto)) {
    const e = bruto as Record<string, unknown>;
    if (!('gateways' in e)) return { ...e, gateways: [] };
  }
  return bruto;
}

export function validarEsquema(bruto: unknown): ResultadoValidacao {
  const migrado = migrar(bruto);
  const erros = esquemaEstado(migrado, 'estado');
  if (erros.length) return { ok: false, erros: erros.slice(0, 50) };
  return { ok: true, estado: migrado as Estado };
}
