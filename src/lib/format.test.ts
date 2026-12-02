import { describe, expect, it } from 'vitest';
import { data, dataCurta, lerValor, mesAno, moeda, moedaOuTraco, moedaSinal, numero, paraCampo, pct } from './format';

describe('format', () => {
  it('moeda BRL e USDT', () => {
    expect(moeda(1234.5)).toBe('R$ 1.234,50');
    expect(moeda(-10)).toBe('−R$ 10,00');
    expect(moeda(-0.001)).toBe('R$ 0,00');
    expect(moeda(10, 'USDT')).toBe('10,00 USDT');
    expect(moedaSinal(5)).toBe('+R$ 5,00');
    expect(moedaSinal(-5)).toBe('−R$ 5,00');
    expect(moedaSinal(0)).toBe('R$ 0,00');
    expect(moedaOuTraco(null)).toBe('—');
  });
  it('percentual e número', () => {
    expect(pct(0.1234)).toBe('12,3%');
    expect(pct(-0.2)).toBe('−20,0%');
    expect(pct(null)).toBe('—');
    expect(numero(1234.5, 1)).toBe('1.234,5');
  });
  it('datas', () => {
    expect(data('2026-01-05')).toBe('05/01/2026');
    expect(data(null)).toBe('—');
    expect(dataCurta('2026-01-05')).toBe('05/01');
    expect(mesAno('2026-03')).toBe('mar/26');
  });
  it('lê valores digitados', () => {
    expect(lerValor('1.234,56')).toBe(1234.56);
    expect(lerValor('1234,5')).toBe(1234.5);
    expect(lerValor('1234.56')).toBe(1234.56);
    expect(lerValor('1.000')).toBe(1000);
    expect(lerValor('12.345')).toBe(12345);
    expect(lerValor('10.5')).toBe(10.5);
    expect(lerValor('-2.500')).toBe(-2500);
    expect(lerValor('1.234.567')).toBe(1234567);
    expect(lerValor('R$ 10')).toBe(10);
    expect(lerValor('-3,5')).toBe(-3.5);
    expect(lerValor('')).toBeNaN();
    expect(lerValor('abc')).toBeNaN();
    expect(lerValor('-')).toBeNaN();
    expect(paraCampo(10.5)).toBe('10,5');
    expect(paraCampo(undefined)).toBe('');
  });
});

import { eixo } from './format';
describe('eixo', () => {
  it('compacta milhares', () => {
    expect(eixo(2500)).toBe('2,5k');
    expect(eixo(-1000)).toBe('−1k');
    expect(eixo(999.6)).toBe('1.000');
    expect(eixo(12)).toBe('12');
  });
});
