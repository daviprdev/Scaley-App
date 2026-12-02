import { describe, expect, it } from 'vitest';
import type { Transacao } from '@/types/domain';
import { comparativoMensal, despesasPorCategoria, filtrarTransacoes, totaisPorMoeda } from './relatorio';

const t = (p: Partial<Transacao>): Transacao => ({
  id: 'x', escopo: 'operacional', tipo: 'despesa', valor: 10, moeda: 'BRL', data: '2026-01-10', origem: 'banco', contaId: 'a', categoriaId: 'c', descricao: '', criadoEm: '', ...p,
});

describe('relatório', () => {
  const ts = [
    t({}), t({ tipo: 'receita', valor: 100, operacaoId: 'o' }), t({ tipo: 'transferencia', valor: 50, contaDestinoId: 'b' }),
    t({ tipo: 'ajuste', valor: -3 }), t({ moeda: 'USDT', valor: 7, contaId: 'u' }), t({ data: '2026-02-03', valor: 20, escopo: 'pessoal', categoriaId: undefined, cartaoId: 'k', origem: 'cartao', contaId: undefined }),
  ];
  it('filtros combinados', () => {
    expect(filtrarTransacoes(ts, { de: '2026-01-01', ate: '2026-01-31' })).toHaveLength(5);
    expect(filtrarTransacoes(ts, { de: '2026-01-01', ate: '2026-12-31', escopo: 'pessoal' })).toHaveLength(1);
    expect(filtrarTransacoes(ts, { de: '2026-01-01', ate: '2026-12-31', contaId: 'b' })).toHaveLength(1);
    expect(filtrarTransacoes(ts, { de: '2026-01-01', ate: '2026-12-31', operacaoId: 'o' })).toHaveLength(1);
    expect(filtrarTransacoes(ts, { de: '2026-01-01', ate: '2026-12-31', categoriaId: 'c' })).toHaveLength(5);
    expect(filtrarTransacoes(ts, { de: '2026-01-01', ate: '2026-12-31', cartaoId: 'k' })).toHaveLength(1);
  });
  it('totais nunca misturam moedas', () => {
    const r = totaisPorMoeda(ts);
    expect(r.BRL).toEqual({ entradas: 100, saidas: 30, resultado: 70, ajustes: -3, quantidade: 5 });
    expect(r.USDT).toEqual({ entradas: 0, saidas: 7, resultado: -7, ajustes: 0, quantidade: 1 });
  });
  it('despesas por categoria', () => {
    expect(despesasPorCategoria(ts, 'BRL')).toEqual([{ categoriaId: null, total: 20 }, { categoriaId: 'c', total: 10 }]);
  });
  it('comparativo mensal com variação', () => {
    const c = comparativoMensal(ts, ['2025-12', '2026-01', '2026-02'], 'BRL');
    expect(c.map((x) => [x.mes, x.receitas, x.despesas, x.resultado, x.variacaoDespesas])).toEqual([
      ['2025-12', 0, 0, 0, null],
      ['2026-01', 100, 10, 90, null],
      ['2026-02', 0, 20, -20, 1],
    ]);
  });
});
