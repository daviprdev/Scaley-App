import { describe, expect, it } from 'vitest';
import type { ContaBancaria, Transacao } from '@/types/domain';
import { efeitoNoSaldo, equivalenciaEstimada, saldoAposTransacao, saldoConsolidado, saldoDaConta } from './contas';

const t = (p: Partial<Transacao>): Transacao => ({
  id: 'x', escopo: 'pessoal', tipo: 'despesa', valor: 10, moeda: 'BRL', data: '2026-01-01', origem: 'banco', contaId: 'a', descricao: '', criadoEm: '', ...p,
});
const conta = (p: Partial<ContaBancaria>): ContaBancaria => ({
  id: 'a', nome: 'A', tipo: 'corrente', moeda: 'BRL', saldoInicial: 0, saldoAtual: 0, cor: '#fff', ativa: true, ordem: 0, ...p,
});

describe('contas', () => {
  it('efeito por tipo', () => {
    expect(efeitoNoSaldo(t({ tipo: 'despesa' }), 'a')).toBe(-10);
    expect(efeitoNoSaldo(t({ tipo: 'receita' }), 'a')).toBe(10);
    expect(efeitoNoSaldo(t({ tipo: 'ajuste', valor: -3 }), 'a')).toBe(-3);
    expect(efeitoNoSaldo(t({ tipo: 'transferencia', contaDestinoId: 'b' }), 'a')).toBe(-10);
    expect(efeitoNoSaldo(t({ tipo: 'transferencia', contaDestinoId: 'b' }), 'b')).toBe(10);
    expect(efeitoNoSaldo(t({ tipo: 'despesa' }), 'b')).toBe(0);
    expect(efeitoNoSaldo(t({ tipo: 'receita', contaId: 'z' }), 'a')).toBe(0);
    expect(efeitoNoSaldo(t({ tipo: 'ajuste', contaId: 'z' }), 'a')).toBe(0);
  });
  it('cartão nunca mexe no banco', () => {
    expect(efeitoNoSaldo(t({ origem: 'cartao', cartaoId: 'c', contaId: undefined }), 'a')).toBe(0);
  });
  it('saldo e consolidação por moeda, só contas ativas', () => {
    expect(saldoDaConta(conta({ saldoInicial: 100 }), [t({}), t({ tipo: 'receita', valor: 0.3 })])).toBe(90.3);
    const contas = [
      conta({ saldoAtual: 10 }),
      conta({ id: 'b', saldoAtual: 5, ativa: false }),
      conta({ id: 'c', moeda: 'USDT', saldoAtual: 7 }),
    ];
    expect(saldoConsolidado(contas, 'BRL')).toBe(10);
    expect(saldoConsolidado(contas, 'USDT')).toBe(7);
  });
  it('equivalência estimada', () => {
    expect(equivalenciaEstimada(10, 5.5)).toBe(55);
    expect(equivalenciaEstimada(10, 0)).toBeNull();
  });
  it('saldo após transação', () => {
    expect(saldoAposTransacao(100, t({}), 'a')).toBe(90);
  });
});
