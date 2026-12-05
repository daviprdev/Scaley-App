/**
 * Store em memória. O estado completo vive aqui enquanto o cofre está aberto.
 * Toda mutação passa por aplicar(): domínio → recalcular → set → persistir().
 */
import { create } from 'zustand';
import type { Escopo, Estado } from '@/types/domain';
import { ErroDominio, type Ctx } from '@/domain/base';
import { recalcular } from '@/domain/derivados';
import { executarRotinas } from '@/domain/rotinas';
import { ctxAgora } from './ctx';
import { definirChave, encerrarPersistencia, ouvirGravacao, persistir, type StatusGravacao } from './persistencia';
import { toast } from './toasts';
import { alertasDeGasto } from './visoes';
import { notificar } from '@/lib/notificacoes';

/** Alertas de gasto: sempre como aviso na tela; como notificação do sistema se estiverem ativas. */
function avisarGastos(antes: Estado, depois: Estado, hoje: string) {
  let msgs: string[];
  try {
    msgs = alertasDeGasto(antes, depois, hoje);
  } catch {
    return;
  }
  const n = depois.config.notificacoes;
  for (const m of msgs) {
    setTimeout(() => toast(m, 'alerta'), 600);
    if (n?.ativas) void notificar('Alerta de gasto', m, `alerta-${hoje}-${m.slice(0, 20)}`);
  }
}

export type Fase = 'iniciando' | 'novo' | 'bloqueado' | 'aberto' | 'erro';

export type Resultado = { ok: true } | { ok: false; erro: string };

interface AppStore {
  fase: Fase;
  estado: Estado | null;
  mascarado: boolean;
  gravacao: StatusGravacao;
  avisos: string[];
  erroFatal: string | null;
  definirFase: (f: Fase, erro?: string) => void;
  abrir: (estado: Estado, chave: CryptoKey) => void;
  bloquear: () => Promise<void>;
  mascarar: (v: boolean) => void;
  aplicar: (fn: (e: Estado, ctx: Ctx) => Estado) => Resultado;
  substituir: (e: Estado) => void;
  rodarRotinas: () => void;
  dispensarAvisos: () => void;
}

export const useApp = create<AppStore>((set, get) => ({
  fase: 'iniciando',
  estado: null,
  mascarado: false,
  gravacao: 'ok',
  avisos: [],
  erroFatal: null,

  definirFase: (fase, erro) => set({ fase, erroFatal: erro ?? null }),

  abrir: (estado, chave) => {
    definirChave(chave);
    set({ estado, fase: 'aberto', mascarado: false, erroFatal: null });
    get().rodarRotinas();
  },

  bloquear: async () => {
    if (get().fase !== 'aberto') return;
    await encerrarPersistencia();
    set({ estado: null, fase: 'bloqueado', avisos: [] });
  },

  mascarar: (mascarado) => set({ mascarado }),

  aplicar: (fn) => {
    const atual = get().estado;
    if (!atual) return { ok: false, erro: 'Cofre bloqueado.' };
    try {
      const ctx = ctxAgora();
      const novo = recalcular(fn(atual, ctx));
      set({ estado: novo });
      persistir(novo);
      avisarGastos(atual, novo, ctx.hoje);
      return { ok: true };
    } catch (err) {
      if (err instanceof ErroDominio) return { ok: false, erro: err.message };
      console.error(err);
      return { ok: false, erro: 'Erro inesperado. Nada foi alterado.' };
    }
  },

  substituir: (estado) => {
    set({ estado });
    persistir(estado);
  },

  rodarRotinas: () => {
    const e = get().estado;
    if (!e) return;
    try {
      const r = executarRotinas(e, ctxAgora());
      if (r.mudou) {
        set({ estado: r.estado });
        persistir(r.estado);
        const partes = [];
        if (r.assinaturasGeradas) partes.push(`${r.assinaturasGeradas} assinatura(s) lançada(s)`);
        if (r.faturasFechadas) partes.push(`${r.faturasFechadas} fatura(s) fechada(s)`);
        if (r.exemplosRemovidos) partes.push('dados de exemplo removidos');
        const msg = partes.join(' · ');
        toast(msg.charAt(0).toUpperCase() + msg.slice(1) + '.', 'info');
      }
      if (r.avisos.length) set({ avisos: r.avisos });
    } catch (err) {
      console.error('Falha nas rotinas automáticas', err);
    }
  },

  dispensarAvisos: () => set({ avisos: [] }),
}));

ouvirGravacao((gravacao) => useApp.setState({ gravacao }));

/** Estado garantido (só usar dentro da área desbloqueada). */
export function useEstado(): Estado {
  const e = useApp((s) => s.estado);
  if (!e) throw new Error('Estado indisponível com o cofre bloqueado.');
  return e;
}

/** Executa uma mutação e mostra o erro (ou o sucesso) num toast. */
export function executar(fn: (e: Estado, ctx: Ctx) => Estado, sucesso?: string): boolean {
  const r = useApp.getState().aplicar(fn);
  if (!r.ok) {
    toast(r.erro, 'erro');
    return false;
  }
  if (sucesso) toast(sucesso, 'sucesso');
  return true;
}

export function useEscopo(): Escopo {
  return useApp((s) => s.estado?.config.acentoEscopo ?? 'pessoal');
}
