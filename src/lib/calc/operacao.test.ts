import { describe, expect, it } from 'vitest';
import type { DiaOperacao, MovimentoEstoque } from '@/types/domain';
import {
  alertasOperacao, atingiuMeta, churn, churnMedio, consolidarDias, contasAtivasAntesDe, contasAtivasSerie,
  contasMinimasEquilibrio, custoConsumoDoDia, custoDia, custoMedioConta, custoPorContaCriada, custoReposicao,
  lucroDia, margem, paraEntradas, paybackDia, previewDia, primeiraDataContasNegativas, receitaPorContaViva,
  resumoOperacao, roi, serieOperacao, type DiaEntrada,
} from './operacao';

const d = (data: string, criadas: number, banidas: number, receita: number, custoDireto: number, custoConsumo = 0): DiaEntrada => ({
  data, contasCriadas: criadas, contasBanidas: banidas, receita, custoDireto, custoConsumo,
});

const mov = (p: Partial<MovimentoEstoque>): MovimentoEstoque => ({
  id: 'm', insumoId: 'i', tipo: 'consumo', quantidade: 1, custoUnitario: 1, data: '2026-01-01', criadoEm: '2026-01-01T00:00:00Z', ...p,
});

describe('por dia', () => {
  it('custo, lucro e razões com null em base zero', () => {
    expect(custoDia({ custoDireto: 10, custoConsumo: 5.5 })).toBe(15.5);
    expect(lucroDia(100, 15.5)).toBe(84.5);
    expect(churn(2, 10)).toBe(0.2);
    expect(churn(2, 0)).toBeNull();
    expect(receitaPorContaViva(100, 4)).toBe(25);
    expect(receitaPorContaViva(100, 0)).toBeNull();
    expect(custoPorContaCriada(30, 3)).toBe(10);
    expect(custoPorContaCriada(30, 0)).toBeNull();
  });
  it('contas ativas acumulam criadas − banidas', () => {
    expect(contasAtivasSerie([{ contasCriadas: 10, contasBanidas: 0 }, { contasCriadas: 5, contasBanidas: 3 }])).toEqual([10, 12]);
  });
  it('custo de consumo soma só consumo do dia', () => {
    const movs = [
      mov({ diaOperacaoId: 'd1', quantidade: 2, custoUnitario: 3 }),
      mov({ diaOperacaoId: 'd1', quantidade: 1, custoUnitario: 0.5 }),
      mov({ diaOperacaoId: 'd2', quantidade: 9, custoUnitario: 9 }),
      mov({ diaOperacaoId: 'd1', tipo: 'compra', quantidade: 9, custoUnitario: 9 }),
    ];
    expect(custoConsumoDoDia(movs, 'd1')).toBe(6.5);
  });
  it('paraEntradas ordena e injeta custo de consumo', () => {
    const dias: DiaOperacao[] = [
      { id: 'b', operacaoId: 'o', data: '2026-01-02', contasCriadas: 1, contasBanidas: 0, receita: 0, custoDireto: 0, observacao: '', fechado: false },
      { id: 'a', operacaoId: 'o', data: '2026-01-01', contasCriadas: 2, contasBanidas: 0, receita: 5, custoDireto: 1, observacao: '', fechado: false },
    ];
    const e = paraEntradas(dias, [mov({ diaOperacaoId: 'a', quantidade: 2, custoUnitario: 2 })]);
    expect(e.map((x) => x.data)).toEqual(['2026-01-01', '2026-01-02']);
    expect(e[0]?.custoConsumo).toBe(4);
  });
});

describe('série e acumulados', () => {
  const serie = serieOperacao([
    d('2026-01-02', 10, 2, 200, 50, 30),
    d('2026-01-01', 20, 0, 0, 100, 100),
    d('2026-01-03', 0, 4, 300, 20),
  ]);
  it('ordena, acumula e calcula churn sobre o dia anterior', () => {
    expect(serie.map((s) => s.contasAtivas)).toEqual([20, 28, 24]);
    expect(serie[0]?.churn).toBeNull();
    expect(serie[1]?.churn).toBe(2 / 20);
    expect(serie[2]?.churn).toBe(4 / 28);
    expect(serie[2]?.receitaAcum).toBe(500);
    expect(serie[2]?.custoAcum).toBe(300);
    expect(serie[2]?.lucroAcum).toBe(200);
  });
  it('médias de 7 dias e custo de reposição', () => {
    const u = serie[2]!;
    const ch = (0.1 + 4 / 28) / 2;
    expect(u.churnMedio7d).toBeCloseTo(ch, 10);
    expect(u.custoMedioConta7d).toBe(300 / 30);
    expect(u.custoReposicaoDia).toBeCloseTo(24 * ch * 10, 10);
    expect(u.receitaLiquidaPosRepos).toBeCloseTo(300 - 24 * ch * 10, 10);
    expect(serie[0]?.custoReposicaoDia).toBeNull();
    expect(serie[0]?.receitaLiquidaPosRepos).toBeNull();
  });
  it('janela de 7 dias ignora dias antigos', () => {
    const s = serieOperacao([d('2026-01-01', 10, 0, 0, 1000), d('2026-01-09', 10, 1, 10, 10)]);
    expect(s[1]?.custoMedioConta7d).toBe(1);
    expect(s[1]?.churnMedio7d).toBe(0.1);
  });
  it('helpers de janela', () => {
    expect(churnMedio([{ churn: null }, { churn: 0.2 }, { churn: 0.4 }])).toBeCloseTo(0.3);
    expect(churnMedio([{ churn: null }])).toBeNull();
    expect(custoMedioConta([{ custoDia: 10, contasCriadas: 0 }])).toBeNull();
    expect(custoReposicao(10, 0, null)).toBe(0);
    expect(custoReposicao(10, null, 5)).toBeNull();
    expect(custoReposicao(10, 0.1, null)).toBeNull();
    expect(custoReposicao(10, 0.1, 5)).toBe(5);
  });
  it('roi, margem e payback', () => {
    expect(roi(150, 100)).toBe(0.5);
    expect(roi(10, 0)).toBeNull();
    expect(margem(50, 200)).toBe(0.25);
    expect(margem(50, 0)).toBeNull();
    expect(paybackDia(serie)).toBe('2026-01-03');
    expect(paybackDia(serie.slice(0, 2))).toBeNull();
    expect(paybackDia([{ data: 'x', receitaAcum: 0, custoAcum: 0 }])).toBeNull();
  });
});

describe('equilíbrio', () => {
  it('fórmula e casos nulos', () => {
    // 100 / (20 − 2 − 0.1 × 30) = 100 / 15 = 6.67 → 7
    expect(contasMinimasEquilibrio(100, 20, 2, 0.1, 30)).toBe(7);
    expect(contasMinimasEquilibrio(100, 20, 2, 0, null)).toBe(6);
    expect(contasMinimasEquilibrio(100, null, 2, 0.1, 30)).toBeNull();
    expect(contasMinimasEquilibrio(100, 20, null, 0.1, 30)).toBeNull();
    expect(contasMinimasEquilibrio(100, 20, 2, null, 30)).toBeNull();
    expect(contasMinimasEquilibrio(100, 20, 2, 0.1, null)).toBeNull();
    expect(contasMinimasEquilibrio(100, 5, 2, 0.1, 30)).toBeNull();
    expect(contasMinimasEquilibrio(0, 20, 0, 0, null)).toBe(0);
  });
});

describe('resumo e alertas', () => {
  it('resumo vazio', () => {
    const r = resumoOperacao([], 10);
    expect(r.diasOperados).toBe(0);
    expect(r.roiAcum).toBeNull();
    expect(alertasOperacao([], r)).toEqual([]);
  });
  it('resumo completo', () => {
    const s = serieOperacao([d('2026-01-01', 10, 0, 100, 50), d('2026-01-02', 0, 2, 160, 20)]);
    const r = resumoOperacao(s, 10);
    expect(r.contasAtivasAtual).toBe(8);
    expect(r.custoPorContaViva).toBe(70 / 8);
    expect(r.receitaPorContaVivaAcum).toBe(260 / 8);
    expect(r.roiAcum).toBeCloseTo(190 / 70);
    expect(r.margemAcum).toBeCloseTo(190 / 260);
    expect(r.receitaPorContaVivaMedia).toBeCloseTo((10 + 20) / 2);
    expect(r.custoVariavelPorConta).toBeCloseTo((5 + 2.5) / 2);
    expect(r.contasMinimasEquilibrio).not.toBeNull();
  });
  it('custoPorContaViva null sem contas ativas', () => {
    const s = serieOperacao([d('2026-01-01', 2, 0, 0, 10), d('2026-01-02', 0, 2, 0, 0)]);
    expect(resumoOperacao(s, 0).custoPorContaViva).toBeNull();
  });
  it('dispara os quatro alertas', () => {
    const dias: DiaEntrada[] = [];
    for (let i = 1; i <= 15; i++) dias.push(d(`2026-01-${String(i).padStart(2, '0')}`, 10, 5, 10, 200));
    const s = serieOperacao(dias);
    const a = alertasOperacao(s, resumoOperacao(s, 0)).map((x) => x.codigo);
    expect(a).toEqual(['noOsso', 'margemComprimida', 'sugereMorta', 'semPayback']);
  });
  it('operação saudável não dispara alerta', () => {
    const s = serieOperacao([d('2026-01-01', 10, 0, 1000, 10), d('2026-01-02', 0, 1, 1000, 10), d('2026-01-03', 1, 1, 1000, 10)]);
    expect(alertasOperacao(s, resumoOperacao(s, 0))).toEqual([]);
  });
});

describe('consolidação, meta e validações', () => {
  it('consolida por data', () => {
    const c = consolidarDias([[d('2026-01-01', 1, 0, 10, 1, 1)], [d('2026-01-01', 2, 1, 20, 2, 2), d('2025-12-31', 1, 0, 0, 0)]]);
    expect(c).toEqual([d('2025-12-31', 1, 0, 0, 0), d('2026-01-01', 3, 1, 30, 3, 3)]);
  });
  it('meta', () => {
    expect(atingiuMeta(100, null)).toBeNull();
    expect(atingiuMeta(100, undefined)).toBeNull();
    expect(atingiuMeta(100, 0)).toBeNull();
    expect(atingiuMeta(100, 100)).toBe(true);
    expect(atingiuMeta(99, 100)).toBe(false);
  });
  it('ativas antes de uma data e primeira data negativa', () => {
    const dias = [d('2026-01-01', 5, 0, 0, 0), d('2026-01-02', 0, 3, 0, 0), d('2026-01-03', 0, 3, 0, 0)];
    expect(contasAtivasAntesDe(dias, '2026-01-03')).toBe(2);
    expect(primeiraDataContasNegativas(dias)).toBe('2026-01-03');
    expect(primeiraDataContasNegativas(dias.slice(0, 2))).toBeNull();
  });
  it('preview substitui o dia em edição', () => {
    const p = previewDia([d('2026-01-01', 10, 0, 0, 0), d('2026-01-02', 1, 1, 1, 1)], d('2026-01-02', 0, 2, 50, 10));
    expect(p?.contasAtivas).toBe(8);
    expect(p?.lucroDia).toBe(40);
    expect(p?.churn).toBe(0.2);
  });
});
