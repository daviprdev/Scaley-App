import { describe, expect, it } from 'vitest';
import type { MovimentoEstoque } from '@/types/domain';
import { estadoInsumo, podeConsumir, valorEmEstoque } from './estoque';

const m = (p: Partial<MovimentoEstoque>): MovimentoEstoque => ({
  id: 'm', insumoId: 'i', tipo: 'compra', quantidade: 10, custoUnitario: 2, data: '2026-01-01', criadoEm: '2026-01-01T00:00:00Z', ...p,
});

describe('estoque', () => {
  it('custo médio ponderado e saldo', () => {
    const r = estadoInsumo([
      m({}),
      m({ tipo: 'consumo', quantidade: 4, data: '2026-01-02' }),
      m({ quantidade: 6, custoUnitario: 4, data: '2026-01-03' }),
    ]);
    expect(r.estoque).toBe(12);
    expect(r.custoUnitario).toBe(3);
    expect(r.minimo).toBe(0);
  });
  it('ordena por data e detecta saldo negativo', () => {
    const r = estadoInsumo([m({ data: '2026-01-05' }), m({ tipo: 'consumo', quantidade: 3, data: '2026-01-01' })]);
    expect(r.minimo).toBe(-3);
    expect(r.estoque).toBe(7);
  });
  it('ajuste mexe só na quantidade; sem movimentos usa custo inicial', () => {
    expect(estadoInsumo([m({}), m({ tipo: 'ajuste', quantidade: -2, custoUnitario: 99 })])).toEqual({ estoque: 8, custoUnitario: 2, minimo: 0 });
    expect(estadoInsumo([], 1.5)).toEqual({ estoque: 0, custoUnitario: 1.5, minimo: 0 });
  });
  it('compra após estoque zerado assume o custo da compra', () => {
    const r = estadoInsumo([m({ tipo: 'compra', quantidade: 0, custoUnitario: 7 })]);
    expect(r.custoUnitario).toBe(7);
  });
  it('pode consumir até o disponível', () => {
    expect(podeConsumir(5, 5)).toBe(true);
    expect(podeConsumir(5, 5.01)).toBe(false);
    expect(podeConsumir(5, 0)).toBe(false);
    expect(valorEmEstoque(3, 1.333)).toBe(4);
  });
});

import { custoDeConsumo, disponivelParaDia } from './estoque';

describe('custo de consumo', () => {
  it('soma quantidade × custo e devolve disponível do dia', () => {
    expect(custoDeConsumo([{ quantidade: 2, custoUnitario: 1.5 }, { quantidade: 1, custoUnitario: 0.335 }])).toBe(3.34);
    expect(custoDeConsumo([])).toBe(0);
    expect(disponivelParaDia(3, 2)).toBe(5);
  });
});
