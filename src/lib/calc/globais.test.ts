import { describe, expect, it } from 'vitest';
import type { Transacao } from '@/types/domain';
import { burnRate30d, ehSaidaBRL, runwayDias } from './globais';

const t = (p: Partial<Transacao>): Transacao => ({
  id: 'x', escopo: 'pessoal', tipo: 'despesa', valor: 30, moeda: 'BRL', data: '2026-01-20', origem: 'banco', descricao: '', criadoEm: '', ...p,
});

describe('globais', () => {
  it('saída = despesa BRL', () => {
    expect(ehSaidaBRL(t({}))).toBe(true);
    expect(ehSaidaBRL(t({ moeda: 'USDT' }))).toBe(false);
    expect(ehSaidaBRL(t({ tipo: 'transferencia' }))).toBe(false);
  });
  it('burn rate de 30 dias inclui cartão e ignora fora da janela', () => {
    const ts = [t({}), t({ origem: 'cartao', valor: 60 }), t({ data: '2025-12-01' }), t({ tipo: 'receita', valor: 1000 }), t({ data: '2026-02-01' })];
    expect(burnRate30d(ts, '2026-01-25')).toBe(3);
  });
  it('runway', () => {
    expect(runwayDias(300, 3)).toBe(100);
    expect(runwayDias(300, 0)).toBeNull();
    expect(runwayDias(-10, 3)).toBe(0);
  });
});
