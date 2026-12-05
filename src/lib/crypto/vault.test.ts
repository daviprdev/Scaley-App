import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import {
  abrirComPin, apagarCofre, atrasoPorFalhas, criarCofre, ErroCofre, estadoTentativas, existeCofre, gravarDocumento,
  recuperarComCodigo, trocarPin,
} from './vault';

const IT = 1000;

describe('cofre', () => {
  beforeEach(async () => {
    await apagarCofre();
  });

  it('cria, abre e nada fica em texto claro', async () => {
    expect(await existeCofre()).toBe(false);
    const { chave, codigoRecuperacao } = await criarCofre('123456', { saldo: 'R$ 999,00 segredo' }, 1, IT);
    expect(codigoRecuperacao).toMatch(/-/);
    const bruto = JSON.stringify(await db.vault.toArray());
    expect(bruto).not.toContain('segredo');
    expect(bruto).not.toContain('999');
    await gravarDocumento(chave, { saldo: 'outro segredo' }, 1);
    const s = await abrirComPin('123456');
    expect(s.dados).toEqual({ saldo: 'outro segredo' });
  });

  it('PIN errado não revela nada e aplica atraso progressivo após 5 falhas', async () => {
    await criarCofre('123456', { a: 1 }, 1, IT);
    for (let i = 1; i <= 4; i++) {
      const e = await abrirComPin('000000').catch((x: unknown) => x);
      expect(e).toBeInstanceOf(ErroCofre);
      expect((e as ErroCofre).codigo).toBe('credencial');
      expect((e as ErroCofre).message).toBe('PIN incorreto.');
    }
    const quinta = (await abrirComPin('000000').catch((x: unknown) => x)) as ErroCofre;
    expect(quinta.esperarMs).toBe(30_000);
    const bloqueado = (await abrirComPin('123456').catch((x: unknown) => x)) as ErroCofre;
    expect(bloqueado.codigo).toBe('bloqueado');
    expect((await estadoTentativas()).falhas).toBe(5);
  });

  it('atraso cresce e tem teto', () => {
    expect(atrasoPorFalhas(4)).toBe(0);
    expect(atrasoPorFalhas(5)).toBe(30_000);
    expect(atrasoPorFalhas(6)).toBe(60_000);
    expect(atrasoPorFalhas(50)).toBe(3_600_000);
  });

  it('código de recuperação redefine o PIN sem perder dados e é de uso único', async () => {
    const { codigoRecuperacao } = await criarCofre('123456', { dados: [1, 2, 3] }, 1, IT);
    const r = await recuperarComCodigo(codigoRecuperacao.toLowerCase(), '999999');
    expect(r.dados).toEqual({ dados: [1, 2, 3] });
    expect(r.novoCodigo).not.toBe(codigoRecuperacao);
    await expect(abrirComPin('123456')).rejects.toBeInstanceOf(ErroCofre);
    expect((await abrirComPin('999999')).dados).toEqual({ dados: [1, 2, 3] });
    await expect(recuperarComCodigo(codigoRecuperacao, '111111')).rejects.toBeInstanceOf(ErroCofre);
    expect((await recuperarComCodigo(r.novoCodigo, '222222')).dados).toEqual({ dados: [1, 2, 3] });
  });

  it('troca de PIN exige o atual', async () => {
    await criarCofre('123456', { x: 1 }, 1, IT);
    await expect(trocarPin('000000', '654321')).rejects.toBeInstanceOf(ErroCofre);
    await trocarPin('123456', '654321');
    expect((await abrirComPin('654321')).dados).toEqual({ x: 1 });
  });

  it('não cria dois cofres nem aceita PIN inválido', async () => {
    await expect(criarCofre('12', {}, 1, IT)).rejects.toBeInstanceOf(ErroCofre);
    await criarCofre('123456', {}, 1, IT);
    await expect(criarCofre('123456', {}, 1, IT)).rejects.toBeInstanceOf(ErroCofre);
  });
});
