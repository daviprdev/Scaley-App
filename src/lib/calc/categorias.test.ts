import { describe, expect, it } from 'vitest';
import type { Categoria, Transacao } from '@/types/domain';
import { estourosDeTeto, excederiaTeto, gastoDoMes, gastoPorCategoriaNoMes } from './categorias';

const t = (p: Partial<Transacao>): Transacao => ({
  id: 'x', escopo: 'pessoal', tipo: 'despesa', valor: 10, moeda: 'BRL', data: '2026-01-05', origem: 'banco', contaId: 'a', categoriaId: 'c1', descricao: '', criadoEm: '', ...p,
});
const cat = (p: Partial<Categoria>): Categoria => ({ id: 'c1', nome: 'Mercado', escopo: 'pessoal', tipo: 'variavel', cor: '#fff', icone: '🛒', ...p });

describe('categorias', () => {
  const ts = [
    t({}), t({ valor: 5 }), t({ categoriaId: 'c2', valor: 50 }),
    t({ data: '2026-02-01' }), t({ escopo: 'operacional' }), t({ moeda: 'USDT' }), t({ tipo: 'receita' }), t({ categoriaId: undefined }),
  ];
  it('gasto por categoria e do mês', () => {
    const g = gastoPorCategoriaNoMes(ts, '2026-01', 'pessoal');
    expect(g.get('c1')).toBe(15);
    expect(g.get('c2')).toBe(50);
    expect(gastoDoMes(ts, '2026-01', 'pessoal')).toBe(75);
    expect(gastoDoMes(ts, '2026-01', 'pessoal', 'USDT')).toBe(10);
  });
  it('estouros ordenados por excesso', () => {
    const e = estourosDeTeto([cat({ tetoMensal: 10 }), cat({ id: 'c2', tetoMensal: 20 }), cat({ id: 'c3', tetoMensal: 5 }), cat({ id: 'c4' })], gastoPorCategoriaNoMes(ts, '2026-01', 'pessoal'));
    expect(e.map((x) => [x.categoria.id, x.excesso])).toEqual([['c2', 30], ['c1', 5]]);
  });
  it('excederia teto', () => {
    expect(excederiaTeto(100, 90, 11)).toBe(true);
    expect(excederiaTeto(100, 90, 10)).toBe(false);
    expect(excederiaTeto(undefined, 90, 1000)).toBe(false);
    expect(excederiaTeto(0, 90, 1000)).toBe(false);
  });
});
