/**
 * Sincronização por conta: o cofre inteiro sobe cifrado (senha da conta) para o
 * Supabase e baixa em qualquer aparelho. Automática após cada gravação e ao abrir.
 * O servidor só vê um blob ilegível; a senha da conta nunca sai do cofre (vai dentro dele, cifrada pelo PIN).
 */
import type { Estado } from '@/types/domain';
import { gerarBackup, abrirBackup, ErroBackup } from '@/lib/backup';
import { baixarSync, enviarSync } from '@/lib/sync';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/sync-creds';

/** Credenciais: as configuradas no cofre ou, por padrão, as embutidas no app. */
function credenciais(e: Estado | null): { url: string; chave: string } {
  return { url: e?.config.supabaseUrl ?? SUPABASE_URL, chave: e?.config.supabaseAnonKey ?? SUPABASE_ANON_KEY };
}

export interface CredenciaisConta {
  usuario: string;
  senha: string;
}

/**
 * Cria o cofre local já vinculado a uma conta (fluxo de primeira entrada no site).
 * Se a conta já tem dados na nuvem, eles viram o conteúdo do cofre; se não, começa vazio.
 * O cofre já nasce com a conta configurada e o primeiro upload é feito aqui.
 */
export async function criarCofreComConta(
  pin: string,
  c: CredenciaisConta,
  opcoes: { exigirContaExistente?: boolean; estadoInicialPronto?: Estado } = {},
): Promise<{ chave: CryptoKey; estado: Estado; codigoRecuperacao: string }> {
  const { url, chave } = credenciais(null);
  const remoto = await baixarSync(url, chave, c.usuario);
  if (opcoes.exigirContaExistente && !remoto) {
    throw new ErroBackup('Não encontramos dados nesta conta. Se é a primeira vez, use “Criar conta”.');
  }
  let estado: Estado;
  if (remoto) {
    // Objeto inválido no caminho (ex.: lixo de teste) é tratado como conta nova;
    // o primeiro upload abaixo o sobrescreve via upsert.
    try {
      const bruto = await abrirBackup(remoto, c.senha);
      const v = validarEsquema(bruto);
      if (!v.ok) throw new Error('esquema');
      estado = recalcular(v.estado);
    } catch {
      estado = opcoes.estadoInicialPronto ?? estadoInicial(ctxAgora());
    }
  } else {
    estado = opcoes.estadoInicialPronto ?? estadoInicial(ctxAgora());
  }
  estado = { ...estado, config: { ...estado.config, sync: { usuario: c.usuario, senha: c.senha, ultimaSync: null } } };
  const r = await criarCofre(pin, estado, VERSAO_ESTADO);
  const blob = await gerarBackup(estado, c.senha);
  await enviarSync(url, chave, c.usuario, blob);
  return { chave: r.chave, estado, codigoRecuperacao: r.codigoRecuperacao };
}
import { mesclarEstados, prepararSubstituicao } from '@/domain/backup';
import { recalcular } from '@/domain/derivados';
import { estadoInicial } from '@/domain/seed';
import { validarEsquema } from '@/lib/schema/estado';
import { criarCofre } from '@/lib/crypto/vault';
import { VERSAO_ESTADO } from '@/types/domain';
import { ctxAgora } from './ctx';
import { ouvirGravacao } from './persistencia';
import { useApp } from './app';

/** Executa uma sincronização (bidirecional por carimbo de tempo): baixa, mescla e sobe o resultado. */
export async function sincronizar(e0: Estado): Promise<{ estado: Estado; baixou: boolean }> {
  const s = e0.config.sync;
  if (!s) throw new ErroBackup('Nenhuma conta de sincronização configurada.');
  const { url, chave } = credenciais(e0);
  const remoto = await baixarSync(url, chave, s.usuario);
  let estado = e0;
  let baixou = false;
  if (remoto) {
    const bruto = await abrirBackup(remoto, s.senha);
    const v = validar(bruto);
    // O carimbo do blob decide quem está à frente; o local mais novo não é sobrescrito.
    const remotoMaisNovo = !v.criadoEm || v.criadoEm > (s.ultimaSync ?? '');
    if (remotoMaisNovo) {
      const r = mesclarEstados(e0, v.estado);
      estado = { ...r.estado, config: { ...r.estado.config, sync: s } };
      baixou = true;
    }
  }
  const blob = await gerarBackup(estado, s.senha);
  await enviarSync(url, chave, s.usuario, blob);
  estado = { ...estado, config: { ...estado.config, sync: { ...s, ultimaSync: new Date().toISOString() } } };
  return { estado, baixou };
}

function validar(bruto: unknown): { estado: Estado; criadoEm: string | null } {
  const v = validarEsquema(bruto);
  if (!v.ok) throw new ErroBackup(`Dados da conta com formato inválido: ${v.erros.slice(0, 3).join('; ')}`);
  const criadoEm =
    bruto && typeof bruto === 'object' && 'criadoEm' in bruto && typeof (bruto as { criadoEm?: unknown }).criadoEm === 'string'
      ? (bruto as { criadoEm: string }).criadoEm
      : null;
  return { estado: v.estado, criadoEm };
}

/**
 * Sincronização automática: alguns segundos após cada gravação e logo ao abrir o app.
 * Silenciosa: falha de rede não interrompe o uso (os dados continuam no aparelho).
 */
let timerSync: ReturnType<typeof setTimeout> | null = null;

function agendarSync(): void {
  if (timerSync) clearTimeout(timerSync);
  timerSync = setTimeout(() => void sincronizarAgora(), 3000);
}

export function ouvirSyncAutomatico(): () => void {
  const des = ouvirGravacao((s) => {
    if (s === 'ok') agendarSync();
  });
  const aoAbrir = useApp.subscribe((fase) => {
    if (fase.fase === 'aberto') void sincronizarAgora();
  });
  return () => {
    des();
    aoAbrir();
    if (timerSync) clearTimeout(timerSync);
  };
}

/** Sincroniza e aplica o resultado no store. Devolve mensagem para toast (null se nada mudou). */
export async function sincronizarAgora(): Promise<string | null> {
  const e = useApp.getState().estado;
  if (!e?.config.sync) return null;
  try {
    const { estado, baixou } = await sincronizar(e);
    if (baixou) {
      useApp.getState().substituir(estado);
      return 'Dados da conta atualizados neste aparelho.';
    }
    useApp.setState({ estado });
    return null;
  } catch (err) {
    console.warn('Sincronização falhou', err);
    return null;
  }
}

/** Primeiro vínculo de conta: escolhe mesclar com o que já existe na nuvem ou sobrescrever. */
export async function vincularConta(usuario: string, senha: string, modo: 'mesclar' | 'substituir'): Promise<string> {
  const e = useApp.getState().estado;
  if (!e) return 'Cofre bloqueado.';
  const cfg = { ...e.config, sync: { usuario, senha, ultimaSync: null } };
  const { url, chave } = credenciais(e);
  const remoto = await baixarSync(url, chave, usuario);
  let estado: Estado = { ...e, config: cfg };
  if (remoto) {
    const bruto = await abrirBackup(remoto, senha);
    if (modo === 'mesclar') {
      const r = mesclarEstados(estado, validar(bruto).estado);
      estado = { ...r.estado, config: { ...r.estado.config, sync: cfg.sync } };
    } else {
      estado = { ...prepararSubstituicao(validar(bruto).estado), config: { ...validar(bruto).estado.config, sync: cfg.sync } };
    }
  }
  const blob = await gerarBackup(estado, senha);
  await enviarSync(url, chave, usuario, blob);
  useApp.getState().substituir({ ...estado, config: { ...estado.config, sync: { ...cfg.sync!, ultimaSync: new Date().toISOString() } } });
  return remoto ? (modo === 'mesclar' ? 'Conta vinculada e dados mesclados.' : 'Conta vinculada: dados locais substituídos pelos da conta.') : 'Conta criada. Seus dados agora sincronizam por ela.';
}

export function desvincularConta(): void {
  const e = useApp.getState().estado;
  if (!e) return;
  const { sync: _s, ...config } = e.config;
  useApp.getState().substituir({ ...e, config });
}
