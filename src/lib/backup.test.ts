import { describe, expect, it } from 'vitest';
import { abrirBackup, ErroBackup, gerarBackup } from './backup';

describe('backup cifrado', () => {
  it('ida e volta com senha própria; senha errada falha', async () => {
    const txt = await gerarBackup({ a: 'segredo' }, 'senha-forte', 100_000);
    expect(txt).not.toContain('segredo');
    expect(await abrirBackup(txt, 'senha-forte')).toEqual({ a: 'segredo' });
    await expect(abrirBackup(txt, 'outra-senha')).rejects.toBeInstanceOf(ErroBackup);
    await expect(abrirBackup('{}', 'x')).rejects.toBeInstanceOf(ErroBackup);
    await expect(abrirBackup('nada', 'x')).rejects.toBeInstanceOf(ErroBackup);
    await expect(gerarBackup({}, 'curta')).rejects.toBeInstanceOf(ErroBackup);
  });
});
