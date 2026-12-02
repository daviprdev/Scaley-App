import { describe, expect, it } from 'vitest';
import { simular, validarEntradas } from './simulador';

const base = { contasIniciais: 100, custoPorConta: 10, churnDiario: 0.1, receitaPorContaDia: 5, custoFixoDiario: 200, dias: 30 };

describe('simulador', () => {
  it('decai pelo churn e acha ponto de prejuízo', () => {
    const r = simular(base);
    expect(r.dias).toHaveLength(30);
    expect(r.dias[0]?.contas).toBeCloseTo(90);
    expect(r.dias[0]?.receita).toBeCloseTo(450);
    expect(r.investimentoInicial).toBe(1000);
    // contas × 5 < 200 ⇔ contas < 40: 100 × 0.9^n < 40 → n = 9
    expect(r.pontoPrejuizo).toBe(9);
    expect(r.lucroTotal).toBeCloseTo(r.receitaTotal - r.custoTotal);
    expect(r.roiProjetado).toBeCloseTo((r.receitaTotal - r.custoTotal) / r.custoTotal);
    // 200 / (5 − 0.1 × 10) = 50
    expect(r.contasMinimasEquilibrio).toBe(50);
  });
  it('payback e cenário sem custo', () => {
    const r = simular({ ...base, custoFixoDiario: 0, churnDiario: 0 });
    expect(r.diaPayback).toBe(2);
    expect(r.pontoPrejuizo).toBeNull();
    const z = simular({ ...base, contasIniciais: 0, custoFixoDiario: 0 });
    expect(z.roiProjetado).toBeNull();
    expect(z.diaPayback).toBeNull();
  });
  it('valida entradas', () => {
    expect(validarEntradas(base)).toEqual([]);
    expect(validarEntradas({ contasIniciais: -1, custoPorConta: -1, churnDiario: 2, receitaPorContaDia: -1, custoFixoDiario: -1, dias: 0 })).toHaveLength(6);
  });
});
