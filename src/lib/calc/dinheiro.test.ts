import { describe, expect, it } from 'vitest';
import { arred2, dividir, media, somar } from './dinheiro';

describe('dinheiro', () => {
  it('arredonda em 2 casas sem erro de ponto flutuante', () => {
    expect(arred2(1.005)).toBe(1.01);
    expect(arred2(-1.005)).toBe(-1.01);
    expect(arred2(Number.NaN)).toBe(0);
    expect(arred2(Infinity)).toBe(0);
  });
  it('soma em centavos', () => {
    expect(somar([0.1, 0.2])).toBe(0.3);
    expect(somar([])).toBe(0);
    expect(somar([10, -2.5])).toBe(7.5);
  });
  it('divide com null em zero', () => {
    expect(dividir(10, 4)).toBe(2.5);
    expect(dividir(10, 0)).toBeNull();
    expect(dividir(Infinity, 1)).toBeNull();
  });
  it('média', () => {
    expect(media([])).toBeNull();
    expect(media([1, 2, 3])).toBe(2);
  });
});
