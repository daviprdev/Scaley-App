import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const gravar = vi.fn((..._a: unknown[]) => Promise.resolve());
vi.mock('@/lib/crypto/vault', () => ({ gravarDocumento: (...a: unknown[]) => gravar(...a) }));

import type { Estado } from '@/types/domain';
import { DEBOUNCE_MS, definirChave, descarregar, encerrarPersistencia, ouvirGravacao, persistir, temPendencia } from './persistencia';

const est = (n: number) => ({ versao: 1, n }) as unknown as Estado;
const chave = {} as CryptoKey;

describe('persistir()', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    gravar.mockClear();
    definirChave(chave);
  });
  afterEach(() => vi.useRealTimers());

  it('agrupa mutações em uma gravação após 400 ms, com o estado mais recente', async () => {
    persistir(est(1));
    persistir(est(2));
    persistir(est(3));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1);
    expect(gravar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(gravar).toHaveBeenCalledTimes(1);
    expect(gravar.mock.calls[0]?.[1]).toEqual(est(3));
    expect(DEBOUNCE_MS).toBe(400);
  });

  it('descarregar grava na hora e encerrar esquece a chave', async () => {
    const status: string[] = [];
    const parar = ouvirGravacao((s) => status.push(s));
    persistir(est(7));
    expect(temPendencia()).toBe(true);
    await encerrarPersistencia();
    expect(gravar).toHaveBeenCalledTimes(1);
    expect(status).toEqual(['pendente', 'salvando', 'ok']);
    persistir(est(8));
    await descarregar();
    expect(gravar).toHaveBeenCalledTimes(1); // sem chave, nada é gravado
    parar();
  });

  it('erro de gravação mantém o estado pendente para nova tentativa', async () => {
    gravar.mockImplementationOnce(() => Promise.reject(new Error('disco cheio')));
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    persistir(est(9));
    await descarregar();
    expect(temPendencia()).toBe(true);
    await descarregar();
    expect(gravar).toHaveBeenCalledTimes(2);
    expect(gravar.mock.calls[1]?.[1]).toEqual(est(9));
    err.mockRestore();
  });
});
