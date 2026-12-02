/**
 * Ponto ÚNICO de escrita em disco. Qualquer mutação chama persistir(estado):
 * JSON → AES-GCM → IndexedDB, com debounce de 400 ms e gravações em fila (nunca fora de ordem).
 */
import type { Estado } from '@/types/domain';
import { gravarDocumento } from '@/lib/crypto/vault';

export type StatusGravacao = 'ok' | 'pendente' | 'salvando' | 'erro';

export const DEBOUNCE_MS = 400;

let chave: CryptoKey | null = null;
let pendente: Estado | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let fila: Promise<void> = Promise.resolve();
const ouvintes = new Set<(s: StatusGravacao) => void>();

function avisar(s: StatusGravacao) {
  for (const f of ouvintes) f(s);
}

export function ouvirGravacao(f: (s: StatusGravacao) => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function definirChave(k: CryptoKey | null): void {
  chave = k;
}

export function persistir(estado: Estado): void {
  pendente = estado;
  avisar('pendente');
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void descarregar(), DEBOUNCE_MS);
}

/** Grava imediatamente o que estiver pendente (usado antes de bloquear). */
export function descarregar(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const estado = pendente;
  const k = chave;
  pendente = null;
  if (!estado || !k) return fila;
  avisar('salvando');
  fila = fila
    .then(() => gravarDocumento(k, estado, estado.versao))
    .then(
      () => avisar(pendente ? 'pendente' : 'ok'),
      (err: unknown) => {
        console.error('Falha ao gravar o cofre', err);
        // Mantém o estado mais recente para a próxima tentativa.
        pendente ??= estado;
        avisar('erro');
      },
    );
  return fila;
}

export function temPendencia(): boolean {
  return pendente !== null;
}

/** Fecha a sessão de escrita: grava o pendente e esquece a chave. */
export async function encerrarPersistencia(): Promise<void> {
  await descarregar();
  chave = null;
}
