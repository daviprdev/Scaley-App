import { describe, expect, it } from 'vitest';
import type { Fatura, Transacao } from '@/types/domain';
import {
  cicloDaCompra, cicloDestino, datasDoCiclo, deveFechar, faturaAbertaAtual, limiteDisponivel, statusDaFatura,
  totalFatura, totalPagoFatura, valorEmAberto,
} from './cartao';

const f = (p: Partial<Fatura>): Fatura => ({
  id: 'f', cartaoId: 'c', ciclo: '2026-01', total: 0, status: 'aberta', dataFechamento: '2026-01-10', dataVencimento: '2026-01-20', valorPago: 0, ...p,
});
const t = (p: Partial<Transacao>): Transacao => ({
  id: 'x', escopo: 'pessoal', tipo: 'despesa', valor: 10, moeda: 'BRL', data: '2026-01-01', origem: 'cartao', cartaoId: 'c', faturaId: 'f', descricao: '', criadoEm: '', ...p,
});

describe('cartão', () => {
  it('ciclo da compra pelo dia de fechamento', () => {
    expect(cicloDaCompra('2026-01-09', 10)).toBe('2026-01');
    expect(cicloDaCompra('2026-01-10', 10)).toBe('2026-02');
    expect(cicloDaCompra('2026-12-15', 10)).toBe('2027-01');
    expect(cicloDaCompra('2026-02-27', 31)).toBe('2026-02');
    expect(cicloDaCompra('2026-02-28', 31)).toBe('2026-03');
  });
  it('datas do ciclo', () => {
    expect(datasDoCiclo('2026-01', 10, 20)).toEqual({ dataFechamento: '2026-01-10', dataVencimento: '2026-01-20' });
    expect(datasDoCiclo('2026-01', 25, 5)).toEqual({ dataFechamento: '2026-01-25', dataVencimento: '2026-02-05' });
  });
  it('compra em fatura fechada vai para o ciclo seguinte', () => {
    const c = { id: 'c', diaFechamento: 10 };
    expect(cicloDestino('2026-01-05', c, [])).toBe('2026-01');
    expect(cicloDestino('2026-01-05', c, [f({ status: 'fechada' })])).toBe('2026-02');
    expect(cicloDestino('2026-01-05', c, [f({ status: 'paga' }), f({ id: 'g', ciclo: '2026-02', status: 'fechada' })])).toBe('2026-03');
    expect(cicloDestino('2026-01-05', c, [f({ status: 'aberta' })])).toBe('2026-01');
    expect(cicloDestino('2026-01-05', c, [f({ cartaoId: 'outro', status: 'fechada' })])).toBe('2026-01');
  });
  it('total, pago, em aberto', () => {
    const ts = [t({}), t({ valor: 5.5 }), t({ faturaId: 'g' }), t({ tipo: 'transferencia', origem: 'banco', vinculo: 'pagamentoFatura', valor: 7 })];
    expect(totalFatura(ts, 'f')).toBe(15.5);
    expect(totalPagoFatura(ts, 'f')).toBe(7);
    expect(valorEmAberto({ total: 15.5, valorPago: 7 })).toBe(8.5);
    expect(valorEmAberto({ total: 5, valorPago: 7 })).toBe(0);
  });
  it('status após pagamento', () => {
    expect(statusDaFatura('fechada', 100, 100)).toBe('paga');
    expect(statusDaFatura('fechada', 100, 30)).toBe('parcial');
    expect(statusDaFatura('aberta', 100, 0)).toBe('aberta');
    expect(statusDaFatura('paga', 100, 0)).toBe('fechada');
    expect(statusDaFatura('parcial', 0, 0)).toBe('aberta');
  });
  it('limite disponível e estorno devolvendo limite', () => {
    const fs = [f({ total: 300, valorPago: 100 }), f({ id: 'g', total: 50 }), f({ id: 'h', cartaoId: 'z', total: 999 })];
    expect(limiteDisponivel({ id: 'c', limite: 1000 }, fs)).toBe(750);
    expect(limiteDisponivel({ id: 'c', limite: 1000 }, [f({ total: 300 - 50, valorPago: 100 }), f({ id: 'g', total: 50 })])).toBe(800);
  });
  it('fechamento automático e fatura aberta atual', () => {
    expect(deveFechar(f({}), '2026-01-10')).toBe(true);
    expect(deveFechar(f({}), '2026-01-09')).toBe(false);
    expect(deveFechar(f({ status: 'paga' }), '2026-02-01')).toBe(false);
    expect(faturaAbertaAtual('c', [f({ id: 'b', ciclo: '2026-02' }), f({ id: 'a' }), f({ id: 'z', ciclo: '2025-12', status: 'paga' })])?.id).toBe('a');
    expect(faturaAbertaAtual('c', [])).toBeNull();
  });
});
