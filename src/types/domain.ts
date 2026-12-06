/** Datas de calendário sempre em 'YYYY-MM-DD' (horário local). Ciclos em 'YYYY-MM'. */
export type DataISO = string;
export type MesISO = string;

export type Escopo = 'pessoal' | 'operacional';
export type Moeda = 'BRL' | 'USDT';
export type Tema = 'escuro' | 'claro';

export interface Config {
  id: 'config';
  moeda: 'BRL';
  cotacaoUsdt: number;
  tema: Tema;
  /** Escopo ativo (define o acento de cor da interface). */
  acentoEscopo: Escopo;
  bloqueioSegundos: number;
  ultimoBackupEm: string | null;
  /** Meta de receita diária consolidada (operacional). */
  metaGlobal: number | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  /** Conta de sincronização: os dados sobem cifrados para o Supabase e baixam em qualquer aparelho. */
  sync?: SyncConfig;
  /** Preferências de lançamento rápido (para reduzir toques). */
  ultimaOrigem?: { tipo: 'banco' | 'cartao'; id: string };
  ultimaCategoria?: Partial<Record<Escopo, string>>;
  notificacoes?: ConfigNotificacoes;
}

/**
 * Notificações locais. Sem servidor e com os dados cifrados, elas só disparam
 * com o app aberto e desbloqueado (ou logo ao desbloquear).
 */
export interface ConfigNotificacoes {
  ativas: boolean;
  resumoDiario: boolean;
  /** 'HH:MM' */
  horaResumo: string;
  limiteGastoDia: number | null;
  limiteGastoMes: number | null;
  alertaTeto: boolean;
  alertaAcimaMedia: boolean;
  mostrarValores: boolean;
  ultimoResumo: DataISO | null;
}

export interface SyncConfig {
  /** Identificador da conta (e-mail ou usuário). Não é segredo; define o caminho do blob. */
  usuario: string;
  /** Senha da sincronização: deriva a chave que cifra o blob na nuvem (não é o PIN). */
  senha: string;
  /** Última sincronização bem-sucedida (instante ISO). */
  ultimaSync: string | null;
}

export interface Perfil {
  nome: string;
  apelido: string;
  avatarEmoji: string;
}

export type TipoConta = 'corrente' | 'digital' | 'poupanca' | 'carteiraCripto';

export interface ContaBancaria {
  id: string;
  nome: string;
  tipo: TipoConta;
  moeda: Moeda;
  saldoInicial: number;
  /** Derivado: saldoInicial + efeito das transações. Recalculado a cada mutação. */
  saldoAtual: number;
  cor: string;
  ativa: boolean;
  ordem: number;
}

export interface Cartao {
  id: string;
  nome: string;
  bancoPagadorId: string;
  limite: number;
  diaFechamento: number;
  diaVencimento: number;
  ativo: boolean;
}

export type StatusFatura = 'aberta' | 'fechada' | 'paga' | 'parcial';

export interface Fatura {
  id: string;
  cartaoId: string;
  ciclo: MesISO;
  /** Derivado: soma das compras vinculadas. */
  total: number;
  status: StatusFatura;
  dataFechamento: DataISO;
  dataVencimento: DataISO;
  bancoDebitoId?: string;
  valorPago: number;
}

export type TipoCategoria = 'fixo' | 'variavel';

export interface Categoria {
  id: string;
  nome: string;
  escopo: Escopo;
  tipo: TipoCategoria;
  cor: string;
  icone: string;
  tetoMensal?: number;
  arquivada?: boolean;
}

export type TipoTransacao = 'despesa' | 'receita' | 'transferencia' | 'ajuste';
export type OrigemTransacao = 'banco' | 'cartao';

/** Marca transações geradas por outro fluxo, para que a exclusão reverta tudo junto. */
export type VinculoTransacao = 'pagamentoFatura' | 'diaReceita' | 'diaCusto' | 'compraInsumo' | 'assinatura';

export interface Transacao {
  id: string;
  escopo: Escopo;
  tipo: TipoTransacao;
  /** Sempre > 0, exceto em 'ajuste', onde é o delta com sinal. */
  valor: number;
  moeda: Moeda;
  data: DataISO;
  categoriaId?: string;
  origem: OrigemTransacao;
  contaId?: string;
  /** Destino de transferência entre contas. */
  contaDestinoId?: string;
  cartaoId?: string;
  faturaId?: string;
  operacaoId?: string;
  diaOperacaoId?: string;
  assinaturaId?: string;
  /** Gateway de pagamento pelo qual a receita entrou (só em receitas). */
  gatewayId?: string;
  vinculo?: VinculoTransacao;
  /** Chave da linha de extrato importada (evita importar duas vezes). */
  importId?: string;
  descricao: string;
  criadoEm: string;
}

export interface Assinatura {
  id: string;
  nome: string;
  valor: number;
  escopo: Escopo;
  categoriaId: string;
  diaVencimento: number;
  origemPagamento: { tipo: OrigemTransacao; id: string };
  ativa: boolean;
  /** Último ciclo 'YYYY-MM' gerado, ou null. */
  ultimaGeracao: MesISO | null;
}

export interface Insumo {
  id: string;
  nome: string;
  unidade: string;
  /** Derivado: custo médio ponderado das compras. */
  custoUnitario: number;
  /** Derivado: soma dos movimentos. */
  estoqueAtual: number;
  escopo: Escopo;
}

export type TipoMovimento = 'compra' | 'consumo' | 'ajuste';

export interface MovimentoEstoque {
  id: string;
  insumoId: string;
  tipo: TipoMovimento;
  /** compra e consumo: > 0. ajuste: delta com sinal. */
  quantidade: number;
  custoUnitario: number;
  data: DataISO;
  transacaoId?: string;
  diaOperacaoId?: string;
  motivo?: string;
  criadoEm: string;
}

/** Gateway de pagamento (nicho adulto): por onde a receita entra e é sacada. */
export interface Gateway {
  id: string;
  nome: string;
  /** Taxa percentual informada (ex.: 0.15 = 15%), só informativa. */
  taxa?: number;
  ativo: boolean;
  observacao: string;
}

export type StatusOperacao = 'simulada' | 'ativa' | 'pausada' | 'encerrada' | 'morta';

export interface Operacao {
  id: string;
  nome: string;
  cliente: string;
  nicho: string;
  dataInicio: DataISO;
  dataFim?: DataISO;
  metaDiaria?: number;
  status: StatusOperacao;
  observacao: string;
}

export interface DiaOperacao {
  id: string;
  operacaoId: string;
  data: DataISO;
  contasCriadas: number;
  contasBanidas: number;
  receita: number;
  custoDireto: number;
  observacao: string;
  fechado: boolean;
}

export interface ContaIg {
  id: string;
  operacaoId: string;
  handle: string;
  status: 'ativa' | 'banida' | 'pausada';
  criadaEm: DataISO;
  banidaEm?: DataISO;
}

export interface EntradasSimulacao {
  contasIniciais: number;
  custoPorConta: number;
  /** Fração diária (0.1 = 10%). */
  churnDiario: number;
  receitaPorContaDia: number;
  custoFixoDiario: number;
  dias: number;
}

export interface Simulacao {
  id: string;
  nome: string;
  criadaEm: string;
  entradas: EntradasSimulacao;
  saidas: {
    roiProjetado: number | null;
    pontoPrejuizo: number | null;
    contasMinimasEquilibrio: number | null;
    lucroTotal: number;
  };
}

export const VERSAO_ESTADO = 1;

export interface Estado {
  versao: number;
  config: Config;
  perfil: Perfil;
  contas: ContaBancaria[];
  cartoes: Cartao[];
  faturas: Fatura[];
  categorias: Categoria[];
  transacoes: Transacao[];
  assinaturas: Assinatura[];
  insumos: Insumo[];
  movimentos: MovimentoEstoque[];
  operacoes: Operacao[];
  dias: DiaOperacao[];
  contasIg: ContaIg[];
  gateways: Gateway[];
  simulacoes: Simulacao[];
}
