import { describe, expect, it } from 'vitest';
import {
  bytesAleatorios, cifrarTexto, decifrarTexto, deBase64, derivarChave, gerarCodigoRecuperacao, importarChaveDados,
  normalizarCodigo, paraBase64, pinValido,
} from './cripto';

describe('cripto', () => {
  it('base64 ida e volta', () => {
    const b = new Uint8Array(70000).map((_, i) => (i * 31) % 256);
    expect(deBase64(paraBase64(b))).toEqual(b);
  });
  it('cifra e decifra; chave errada falha sem revelar nada', async () => {
    const salt = bytesAleatorios(16);
    const k = await derivarChave('123456', salt, 1000);
    const c = await cifrarTexto(k, 'segredo');
    expect(c.ciphertext).not.toContain('segredo');
    expect(await decifrarTexto(k, c)).toBe('segredo');
    const errada = await derivarChave('654321', salt, 1000);
    await expect(decifrarTexto(errada, c)).rejects.toBeTruthy();
  });
  it('IV novo a cada gravação', async () => {
    const k = await importarChaveDados(bytesAleatorios(32));
    const a = await cifrarTexto(k, 'x');
    const b = await cifrarTexto(k, 'x');
    expect(a.iv).not.toBe(b.iv);
    expect(deBase64(a.iv)).toHaveLength(12);
  });
  it('código de recuperação e normalização', () => {
    const c = gerarCodigoRecuperacao();
    expect(c).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
    expect(normalizarCodigo(c.toLowerCase().replace(/-/g, ' '))).toBe(c.replace(/-/g, ''));
    expect(normalizarCodigo('o0-il')).toBe('0011');
  });
  it('PIN de 6 dígitos', () => {
    expect(pinValido('123456')).toBe(true);
    expect(pinValido('12345')).toBe(false);
    expect(pinValido('12345a')).toBe(false);
  });
});
