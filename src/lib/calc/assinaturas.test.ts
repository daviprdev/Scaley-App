import { describe, expect, it } from 'vitest';
import type { Assinatura, Categoria, Fatura, Transacao } from '@/types/domain';
import { ciclosPendentes, custoDiretoFixoMedio, custoFixoDiario, proximoVencimentoAssinatura, proximosVencimentos } from './assinaturas';

const a = (p: Partial<Assinatura>): Assinatura => ({
  id: 'a', nome: 'Claude', valor: 300, escopo: 'operacional', categoriaId: 'c', diaVencimento: 10, origemPagamento: { tipo: 'banco', id: 'b' }, ativa: true, ultimaGeracao: null, ...p,
});

describe('assinaturas', () => {
  it('gera só quando o vencimento chegou, uma vez por mês', () => {
    expect(ciclosPendentes(a({}), '2026-01-09')).toEqual([]);
    expect(ciclosPendentes(a({}), '2026-01-10')).toEqual(['2026-01']);
    expect(ciclosPendentes(a({ ultimaGeracao: '2026-01' }), '2026-01-31')).toEqual([]);
    expect(ciclosPendentes(a({ ultimaGeracao: '2025-11' }), '2026-01-15')).toEqual(['2025-12', '2026-01']);
    expect(ciclosPendentes(a({ ativa: false }), '2026-01-15')).toEqual([]);
  });
  it('próximo vencimento', () => {
    expect(proximoVencimentoAssinatura(a({}), '2026-01-05')).toBe('2026-01-10');
    expect(proximoVencimentoAssinatura(a({ ultimaGeracao: '2026-01' }), '2026-01-15')).toBe('2026-02-10');
    expect(proximoVencimentoAssinatura(a({ ultimaGeracao: '2025-10' }), '2026-01-15')).toBe('2026-01-10');
  });
  it('custo fixo diário', () => {
    const lista = [a({}), a({ id: 'b', valor: 60 }), a({ id: 'c', ativa: false }), a({ id: 'd', escopo: 'pessoal' })];
    expect(custoFixoDiario(lista, 2)).toBe(360 / 30 + 2);
  });
  it('custo direto fixo médio ignora assinaturas e categorias variáveis', () => {
    const cats: Categoria[] = [
      { id: 'fx', nome: 'Mão de obra', escopo: 'operacional', tipo: 'fixo', cor: '', icone: '' },
      { id: 'vr', nome: 'Proxy', escopo: 'operacional', tipo: 'variavel', cor: '', icone: '' },
    ];
    const t = (p: Partial<Transacao>): Transacao => ({
      id: 'x', escopo: 'operacional', tipo: 'despesa', valor: 300, moeda: 'BRL', data: '2026-01-20', origem: 'banco', categoriaId: 'fx', descricao: '', criadoEm: '', ...p,
    });
    const ts = [t({}), t({ vinculo: 'assinatura' }), t({ categoriaId: 'vr' }), t({ data: '2025-12-01' }), t({ moeda: 'USDT' }), t({ categoriaId: undefined })];
    expect(custoDiretoFixoMedio(ts, cats, '2026-01-25')).toBe(10);
  });
  it('próximos vencimentos ordenados', () => {
    const fat: Fatura[] = [
      { id: 'f1', cartaoId: 'k', ciclo: '2026-01', total: 100, valorPago: 20, status: 'parcial', dataFechamento: '2026-01-05', dataVencimento: '2026-01-12', },
      { id: 'f2', cartaoId: 'k', ciclo: '2026-01', total: 100, valorPago: 100, status: 'paga', dataFechamento: '2026-01-05', dataVencimento: '2026-01-12' },
      { id: 'f3', cartaoId: 'k', ciclo: '2026-03', total: 100, valorPago: 0, status: 'aberta', dataFechamento: '2026-03-05', dataVencimento: '2026-03-12' },
      { id: 'f4', cartaoId: 'k', ciclo: '2026-01', total: 0, valorPago: 0, status: 'aberta', dataFechamento: '2026-01-05', dataVencimento: '2026-01-12' },
    ];
    const v = proximosVencimentos([a({}), a({ id: 'p', escopo: 'pessoal', diaVencimento: 3, ultimaGeracao: '2026-01' }), a({ id: 'z', ativa: false })], fat, new Map([['k', 'Nubank']]), '2026-01-05', 30);
    expect(v.map((x) => [x.refId, x.data, x.valor])).toEqual([
      ['a', '2026-01-10', 300],
      ['f1', '2026-01-12', 80],
      ['p', '2026-02-03', 300],
    ]);
    expect(v[1]?.nome).toBe('Fatura Nubank');
    expect(proximosVencimentos([a({}), a({ id: 'p', escopo: 'pessoal' })], [], new Map(), '2026-01-05', 30, 'pessoal').map((x) => x.refId)).toEqual(['p']);
    expect(proximosVencimentos([], [{ ...fat[0]!, cartaoId: 'sem' }], new Map(), '2026-01-05', 30)[0]?.nome).toBe('Fatura');
  });
});
