import { describe, expect, it } from 'vitest';
import type { DiaOperacao, Transacao } from '@/types/domain';
import { acimaDaMedia, cruzouLimite, mediaGastoDiario, intervaloDoPeriodo, movimentosCaixa, primeiraDataCaixa, resumoCaixa, serieCaixa, totalEstimadoBRL } from './caixa';
import { calculadoraRoi } from './calculadora';
import { saldoAposFaturas } from './contas';
import { emAbertoPorBancoPagador } from './cartao';

const t = (p: Partial<Transacao>): Transacao => ({
  id: 'x', escopo: 'pessoal', tipo: 'despesa', valor: 10, moeda: 'BRL', data: '2026-12-01', origem: 'banco', contaId: 'a', descricao: '', criadoEm: '', ...p,
});
const d = (p: Partial<DiaOperacao>): DiaOperacao => ({
  id: 'd1', operacaoId: 'o', data: '2026-12-01', contasCriadas: 0, contasBanidas: 0, receita: 100, custoDireto: 30, observacao: '', fechado: false, ...p,
});

describe('caixa unificado', () => {
  const ts = [
    t({}), t({ tipo: 'receita', valor: 50 }), t({ tipo: 'transferencia', valor: 999 }), t({ moeda: 'USDT', valor: 7 }),
    t({ tipo: 'receita', valor: 200, data: '2026-12-02', vinculo: 'diaReceita', diaOperacaoId: 'd2' }),
    t({ origem: 'cartao', valor: 5, data: '2026-11-15' }),
  ];
  const dias = [d({}), d({ id: 'd2', data: '2026-12-02', receita: 200, custoDireto: 0 })];
  it('diário só entra quando não gerou lançamento no banco (nada conta duas vezes)', () => {
    expect(resumoCaixa(ts, dias, '2026-12-01', '2026-12-31')).toEqual({ ganhos: 350, gastos: 40, lucro: 310 });
    expect(resumoCaixa(ts, dias, '2026-12-01', '2026-12-31', 'USDT')).toEqual({ ganhos: 0, gastos: 7, lucro: -7 });
    expect(movimentosCaixa([], [d({ receita: 0, custoDireto: 0 })])).toEqual([]);
    expect(movimentosCaixa([t({ vinculo: 'diaCusto', diaOperacaoId: 'd1', valor: 30 })], [d({})]).filter((m) => m.gasto === 30)).toHaveLength(1);
  });
  it('série diária e mensal com acumulado', () => {
    const s = serieCaixa(ts, dias, '2026-12-01', '2026-12-03');
    expect(s.granularidade).toBe('dia');
    expect(s.pontos.map((p) => [p.chave, p.lucro, p.lucroAcum])).toEqual([['2026-12-01', 110, 110], ['2026-12-02', 200, 310], ['2026-12-03', 0, 310]]);
    const m = serieCaixa(ts, dias, '2026-01-01', '2026-12-31');
    expect(m.granularidade).toBe('mes');
    expect(m.pontos).toHaveLength(12);
    expect(m.pontos[10]).toMatchObject({ chave: '2026-11', gastos: 5 });
    expect(m.pontos[11]?.lucroAcum).toBe(305);
  });
  it('períodos', () => {
    expect(intervaloDoPeriodo({ tipo: 'mes', mes: '2026-11' }, '2026-12-02', null)).toEqual({ de: '2026-11-01', ate: '2026-11-30' });
    expect(intervaloDoPeriodo({ tipo: 'mes', mes: '2026-12' }, '2026-12-02', null)).toEqual({ de: '2026-12-01', ate: '2026-12-02' });
    expect(intervaloDoPeriodo({ tipo: 'ano', ano: 2025 }, '2026-12-02', null)).toEqual({ de: '2025-01-01', ate: '2025-12-31' });
    expect(intervaloDoPeriodo({ tipo: 'ano', ano: 2026 }, '2026-12-02', null).ate).toBe('2026-12-02');
    expect(intervaloDoPeriodo({ tipo: 'total' }, '2026-12-02', '2026-01-05')).toEqual({ de: '2026-01-05', ate: '2026-12-02' });
    expect(intervaloDoPeriodo({ tipo: 'total' }, '2026-12-02', null).de).toBe('2026-12-02');
    expect(primeiraDataCaixa(ts, dias)).toBe('2026-11-15');
    expect(primeiraDataCaixa([], [])).toBeNull();
  });
  it('média de gasto diário', () => {
    expect(mediaGastoDiario(ts, dias, '2026-12-02', 30)).toBeCloseTo(45 / 30);
  });
  it('total estimado em BRL', () => {
    expect(totalEstimadoBRL(100, 10, 5.5)).toBe(155);
    expect(totalEstimadoBRL(100, 0, 0)).toBe(100);
    expect(totalEstimadoBRL(100, 10, 0)).toBeNull();
  });
  it('alertas de gasto', () => {
    expect(cruzouLimite(90, 110, 100)).toBe(true);
    expect(cruzouLimite(110, 120, 100)).toBe(false);
    expect(cruzouLimite(90, 95, 100)).toBe(false);
    expect(cruzouLimite(90, 110, null)).toBe(false);
    expect(acimaDaMedia(210, 100)).toBe(true);
    expect(acimaDaMedia(200, 100)).toBe(false);
    expect(acimaDaMedia(10, 0)).toBe(false);
  });
});

describe('calculadora e saldo após faturas', () => {
  it('ROI simples', () => {
    expect(calculadoraRoi(1000, 1500, 10)).toEqual({ lucro: 500, roi: 0.5, multiplicador: 1.5, retornoPorDia: 150, paybackDias: 7 });
    expect(calculadoraRoi(0, 100)).toMatchObject({ roi: null, retornoPorDia: null, paybackDias: null });
    expect(calculadoraRoi(100, 0, 5).paybackDias).toBeNull();
  });
  it('saldo após faturas do banco pagador', () => {
    const faturas = [
      { id: 'f', cartaoId: 'k', ciclo: '2026-12', total: 300, valorPago: 100, status: 'parcial' as const, dataFechamento: '', dataVencimento: '' },
      { id: 'g', cartaoId: 'z', ciclo: '2026-12', total: 50, valorPago: 0, status: 'aberta' as const, dataFechamento: '', dataVencimento: '' },
    ];
    expect(emAbertoPorBancoPagador([{ id: 'k', bancoPagadorId: 'a' }, { id: 'z', bancoPagadorId: 'b' }], faturas, 'a')).toBe(200);
    expect(saldoAposFaturas(1000, 200)).toBe(800);
  });
});
