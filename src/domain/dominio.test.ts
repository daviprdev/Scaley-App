import { describe, expect, it } from 'vitest';
import type { Estado } from '@/types/domain';
import { validarEsquema } from '@/lib/schema/estado';
import {
  ajustarEstoque, ajustarSaldo, comprarInsumo, criarAssinatura, criarCartao, criarCategoria, criarConta, criarOperacao,
  definirAssinaturaAtiva, definirDiaFechado, editarTransacao, estadoInicial, excluirCategoria, excluirDia,
  excluirTransacao, executarRotinas, fecharFatura, lancar, mesclarEstados, pagarFatura, salvarDia, transferir,
  verificarIntegridade, type Ctx,
} from './index';

function ctx(hoje = '2026-03-15'): Ctx {
  let n = 0;
  return { hoje, agora: `${hoje}T12:00:00.000Z`, novoId: () => `id${++n}` };
}

function base(c = ctx()): { e: Estado; c: Ctx; brl: string; brl2: string; usdt: string; cartao: string } {
  let e = estadoInicial(c);
  e = criarConta(e, { nome: 'Nubank', tipo: 'digital', moeda: 'BRL', saldoInicial: 1000, cor: '#888' }, c);
  e = criarConta(e, { nome: 'Inter', tipo: 'digital', moeda: 'BRL', saldoInicial: 0, cor: '#888' }, c);
  e = criarConta(e, { nome: 'Binance', tipo: 'carteiraCripto', moeda: 'USDT', saldoInicial: 100, cor: '#888' }, c);
  const [brl, brl2, usdt] = e.contas.map((x) => x.id) as [string, string, string];
  e = criarCartao(e, { nome: 'Roxinho', bancoPagadorId: brl, limite: 500, diaFechamento: 10, diaVencimento: 20 }, c);
  return { e, c, brl, brl2, usdt, cartao: e.cartoes[0]!.id };
}

const conta = (e: Estado, id: string) => e.contas.find((x) => x.id === id)!;
const catId = (e: Estado, nome: string, escopo: 'pessoal' | 'operacional' = 'pessoal') =>
  e.categorias.find((x) => x.nome === nome && x.escopo === escopo)!.id;

describe('seed', () => {
  it('é válido no esquema e na integridade', () => {
    const e = estadoInicial(ctx());
    const v = validarEsquema(JSON.parse(JSON.stringify(e)));
    expect(v.ok).toBe(true);
    expect(verificarIntegridade(e)).toEqual([]);
    expect(e.dias).toHaveLength(5);
    expect(e.categorias.filter((x) => x.escopo === 'pessoal')).toHaveLength(7);
    expect(e.categorias.filter((x) => x.escopo === 'operacional')).toHaveLength(7);
    expect(e.insumos.map((i) => `${i.nome} (${i.unidade})`)).toEqual(['Proxy (GB)', 'Gmail (unidade)', 'Perfil (unidade)', 'Chip (unidade)']);
  });
});

describe('banco', () => {
  it('despesa e receita alteram o saldo; excluir reverte', () => {
    const { e, c, brl } = base();
    const r1 = lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 99.9, data: c.hoje, origem: 'banco', contaId: brl, descricao: '' }, c);
    expect(conta(r1.estado, brl).saldoAtual).toBe(900.1);
    const r2 = lancar(r1.estado, { escopo: 'operacional', tipo: 'receita', valor: 0.2, data: c.hoje, origem: 'banco', contaId: brl, descricao: '' }, c);
    expect(conta(r2.estado, brl).saldoAtual).toBe(900.3);
    expect(conta(excluirTransacao(r2.estado, r1.transacao.id), brl).saldoAtual).toBe(1000.2);
  });
  it('receita vale nos dois grupos (uso unificado no CPF) e valor > 0', () => {
    const { e, c, brl } = base();
    expect(conta(lancar(e, { escopo: 'pessoal', tipo: 'receita', valor: 1, data: c.hoje, origem: 'banco', contaId: brl, descricao: '' }, c).estado, brl).saldoAtual).toBe(1001);
    expect(() => lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 0, data: c.hoje, origem: 'banco', contaId: brl, descricao: '' }, c)).toThrow(/maior que zero/);
    expect(() => lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 1, data: c.hoje, origem: 'banco', descricao: '' }, c)).toThrow(/banco ou cartão/);
  });
  it('transferência mesma moeda, bloqueada entre moedas', () => {
    const { e, c, brl, brl2, usdt } = base();
    const t = transferir(e, { origemId: brl, destinoId: brl2, valor: 300, data: c.hoje, descricao: '', escopo: 'pessoal' }, c);
    expect(conta(t, brl).saldoAtual).toBe(700);
    expect(conta(t, brl2).saldoAtual).toBe(300);
    expect(() => transferir(e, { origemId: brl, destinoId: usdt, valor: 1, data: c.hoje, descricao: '', escopo: 'pessoal' }, c)).toThrow(/moedas/);
  });
  it('ajuste exige motivo e registra delta', () => {
    const { e, c, brl } = base();
    expect(() => ajustarSaldo(e, { contaId: brl, novoSaldo: 950, motivo: '', data: c.hoje, escopo: 'pessoal' }, c)).toThrow(/motivo/);
    const a = ajustarSaldo(e, { contaId: brl, novoSaldo: 950, motivo: 'tarifa', data: c.hoje, escopo: 'pessoal' }, c);
    const t = a.transacoes.at(-1)!;
    expect(t.tipo).toBe('ajuste');
    expect(t.valor).toBe(-50);
    expect(conta(a, brl).saldoAtual).toBe(950);
  });
});

describe('cartão e fatura', () => {
  it('compra não mexe no banco, soma na fatura e reduz limite; estouro bloqueado', () => {
    const { e, c, brl, cartao } = base();
    const r = lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 200, data: '2026-03-15', origem: 'cartao', cartaoId: cartao, descricao: '' }, c);
    expect(conta(r.estado, brl).saldoAtual).toBe(1000);
    const f = r.estado.faturas[0]!;
    expect(f.ciclo).toBe('2026-04');
    expect(f.total).toBe(200);
    expect(() => lancar(r.estado, { escopo: 'pessoal', tipo: 'despesa', valor: 301, data: c.hoje, origem: 'cartao', cartaoId: cartao, descricao: '' }, c)).toThrow(/Limite insuficiente/);
    expect(() => lancar(r.estado, { escopo: 'operacional', tipo: 'receita', valor: 1, data: c.hoje, origem: 'cartao', cartaoId: cartao, descricao: '' }, c)).toThrow(/só aceita despesas/);
  });
  it('compra em fatura fechada vai para o ciclo seguinte; pagamento debita o banco numa transação', () => {
    const { e, c, brl, cartao } = base();
    let s = lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 100, data: '2026-03-05', origem: 'cartao', cartaoId: cartao, descricao: '' }, c).estado;
    const f1 = s.faturas[0]!;
    expect(f1.ciclo).toBe('2026-03');
    expect(() => pagarFatura(s, { faturaId: f1.id, contaId: brl, valor: 100, data: c.hoje }, c)).toThrow(/Feche/);
    s = fecharFatura(s, f1.id);
    s = lancar(s, { escopo: 'pessoal', tipo: 'despesa', valor: 50, data: '2026-03-05', origem: 'cartao', cartaoId: cartao, descricao: '' }, c).estado;
    expect(s.transacoes.at(-1)!.faturaId).not.toBe(f1.id);
    expect(s.faturas.find((f) => f.id === s.transacoes.at(-1)!.faturaId)!.ciclo).toBe('2026-04');

    const antes = s.transacoes.length;
    s = pagarFatura(s, { faturaId: f1.id, contaId: brl, valor: 40, data: c.hoje }, c);
    expect(s.transacoes.length).toBe(antes + 1);
    expect(s.faturas.find((f) => f.id === f1.id)!.status).toBe('parcial');
    expect(conta(s, brl).saldoAtual).toBe(960);
    expect(() => pagarFatura(s, { faturaId: f1.id, contaId: brl, valor: 61, data: c.hoje }, c)).toThrow(/passa/);
    s = pagarFatura(s, { faturaId: f1.id, contaId: brl, valor: 60, data: c.hoje }, c);
    expect(s.faturas.find((f) => f.id === f1.id)!.status).toBe('paga');
    const compra = s.transacoes.find((t) => t.faturaId === f1.id && t.tipo === 'despesa')!;
    expect(() => excluirTransacao(s, compra.id)).toThrow(/já foi paga/);
  });
  it('estorno devolve o limite', () => {
    const { e, c, cartao } = base();
    const r = lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 500, data: c.hoje, origem: 'cartao', cartaoId: cartao, descricao: '' }, c);
    expect(() => lancar(r.estado, { escopo: 'pessoal', tipo: 'despesa', valor: 1, data: c.hoje, origem: 'cartao', cartaoId: cartao, descricao: '' }, c)).toThrow();
    const s = excluirTransacao(r.estado, r.transacao.id);
    expect(() => lancar(s, { escopo: 'pessoal', tipo: 'despesa', valor: 500, data: c.hoje, origem: 'cartao', cartaoId: cartao, descricao: '' }, c)).not.toThrow();
  });
  it('rotina fecha fatura vencida', () => {
    const { e, c, cartao } = base();
    const s = lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 10, data: '2026-03-01', origem: 'cartao', cartaoId: cartao, descricao: '' }, c).estado;
    const r = executarRotinas(s, ctx('2026-03-10'));
    expect(r.faturasFechadas).toBe(1);
    expect(r.estado.faturas[0]!.status).toBe('fechada');
  });
});

describe('categorias', () => {
  it('não exclui com transações, só arquiva', () => {
    const { e, c, brl } = base();
    const id = catId(e, 'Mercado');
    const s = lancar(e, { escopo: 'pessoal', tipo: 'despesa', valor: 1, data: c.hoje, categoriaId: id, origem: 'banco', contaId: brl, descricao: '' }, c).estado;
    expect(() => excluirCategoria(s, id)).toThrow(/Arquive/);
    const n = criarCategoria(s, { nome: 'Pet', escopo: 'pessoal', tipo: 'variavel', cor: '', icone: '🐶' }, c);
    expect(excluirCategoria(n, n.categorias.at(-1)!.id).categorias).toHaveLength(s.categorias.length);
    expect(() => criarCategoria(s, { nome: 'mercado', escopo: 'pessoal', tipo: 'variavel', cor: '', icone: '' }, c)).toThrow(/Já existe/);
  });
});

describe('assinaturas', () => {
  it('gera uma única vez por mês, pausar impede', () => {
    const { e, c, brl } = base(ctx('2026-03-01'));
    let s = criarAssinatura(e, { nome: 'Claude', valor: 110, escopo: 'operacional', categoriaId: catId(e, 'Assinatura de ferramenta', 'operacional'), diaVencimento: 5, origemPagamento: { tipo: 'banco', id: brl }, primeiraCobranca: 'esteMes' }, c);
    expect(executarRotinas(s, ctx('2026-03-04')).assinaturasGeradas).toBe(0);
    const r = executarRotinas(s, ctx('2026-03-05'));
    expect(r.assinaturasGeradas).toBe(1);
    expect(executarRotinas(r.estado, ctx('2026-03-30')).assinaturasGeradas).toBe(0);
    expect(conta(r.estado, brl).saldoAtual).toBe(890);
    s = definirAssinaturaAtiva(r.estado, r.estado.assinaturas[0]!.id, false, c);
    expect(executarRotinas(s, ctx('2026-05-30')).assinaturasGeradas).toBe(0);
    s = definirAssinaturaAtiva(s, s.assinaturas[0]!.id, true, ctx('2026-05-30'));
    expect(executarRotinas(s, ctx('2026-05-30')).assinaturasGeradas).toBe(1);
  });
  it('edição de transação de assinatura preserva vínculo', () => {
    const { e, c, brl } = base(ctx('2026-03-10'));
    const s = criarAssinatura(e, { nome: 'Internet', valor: 100, escopo: 'pessoal', categoriaId: catId(e, 'Moradia'), diaVencimento: 5, origemPagamento: { tipo: 'banco', id: brl }, primeiraCobranca: 'esteMes' }, c);
    const g = executarRotinas(s, c).estado;
    const t = g.transacoes.at(-1)!;
    const ed = editarTransacao(g, t.id, { escopo: 'pessoal', tipo: 'despesa', valor: 120, data: t.data, categoriaId: t.categoriaId, origem: 'banco', contaId: brl, descricao: 'x' }, c);
    expect(ed.transacoes.find((x) => x.id === t.id)).toMatchObject({ valor: 120, vinculo: 'assinatura' });
    expect(conta(ed, brl).saldoAtual).toBe(880);
  });
});

describe('insumos e diário', () => {
  function comEstoque() {
    const b = base();
    const proxy = b.e.insumos[0]!.id;
    const e = comprarInsumo(b.e, { insumoId: proxy, quantidade: 10, valorTotal: 50, data: b.c.hoje, origem: 'banco', contaId: b.brl }, b.c);
    return { ...b, e, proxy };
  }
  it('compra gera despesa + entrada de estoque juntas; excluir reverte ambos', () => {
    const { e, brl, proxy } = comEstoque();
    expect(conta(e, brl).saldoAtual).toBe(950);
    expect(e.insumos[0]).toMatchObject({ estoqueAtual: 10, custoUnitario: 5 });
    const t = e.transacoes.at(-1)!;
    expect(t.vinculo).toBe('compraInsumo');
    expect(t.categoriaId).toBe(catId(e, 'Proxy', 'operacional'));
    const s = excluirTransacao(e, t.id);
    expect(s.insumos.find((i) => i.id === proxy)!.estoqueAtual).toBe(0);
    expect(conta(s, brl).saldoAtual).toBe(1000);
  });
  it('consumo compõe o custo do dia, limitado ao estoque; não gera transação', () => {
    const { e, c, proxy } = comEstoque();
    const op = e.operacoes[0]!.id;
    const dados = { operacaoId: op, data: '2026-03-16', contasCriadas: 5, contasBanidas: 0, receita: 100, custoDireto: 10, observacao: '' };
    expect(() => salvarDia(e, { ...dados, consumos: [{ insumoId: proxy, quantidade: 11 }] }, c)).toThrow(/passa do estoque/);
    const r = salvarDia(e, { ...dados, consumos: [{ insumoId: proxy, quantidade: 4 }] }, c);
    expect(r.estado.insumos[0]!.estoqueAtual).toBe(6);
    expect(r.estado.transacoes.length).toBe(e.transacoes.length);
    // reeditar substitui o consumo, não acumula
    const r2 = salvarDia(r.estado, { ...dados, id: r.dia.id, consumos: [{ insumoId: proxy, quantidade: 10 }] }, c);
    expect(r2.estado.insumos[0]!.estoqueAtual).toBe(0);
    // a compra não pode mais ser excluída: estoque ficaria negativo
    const compra = r2.estado.transacoes.find((t) => t.vinculo === 'compraInsumo')!;
    expect(() => excluirTransacao(r2.estado, compra.id)).toThrow(/negativo/);
    expect(() => ajustarEstoque(r2.estado, { insumoId: proxy, delta: -1, motivo: 'perda', data: c.hoje }, c)).toThrow(/negativo/);
  });
  it('dia único por operação + data; fechado não edita; banidas ≤ ativas', () => {
    const { e, c } = base();
    const op = e.operacoes[0]!.id;
    const dataExistente = e.dias[0]!.data;
    const d = { operacaoId: op, contasCriadas: 1, contasBanidas: 0, receita: 0, custoDireto: 0, observacao: '', consumos: [] };
    expect(() => salvarDia(e, { ...d, data: dataExistente }, c)).toThrow(/Já existe/);
    const fechado = definirDiaFechado(e, e.dias[0]!.id, true);
    expect(() => salvarDia(fechado, { ...d, id: e.dias[0]!.id, data: dataExistente }, c)).toThrow(/fechado/);
    expect(() => excluirDia(fechado, e.dias[0]!.id)).toThrow(/fechado/);
    expect(() => salvarDia(e, { ...d, data: '2026-03-20', contasCriadas: 0, contasBanidas: 9999 }, c)).toThrow(/Banidas/);
    // editar um dia passado não pode deixar dias futuros negativos
    expect(() => salvarDia(e, { ...d, id: e.dias[0]!.id, data: dataExistente, contasCriadas: 0, contasBanidas: 2 }, c)).toThrow(/Banidas/);
  });
  it('caixa do diário cria e substitui lançamentos vinculados', () => {
    const { e, c, brl } = base();
    const op = criarOperacao(e, { nome: 'Op', cliente: '', nicho: '', dataInicio: c.hoje, status: 'ativa', observacao: '' }, c);
    const opId = op.operacoes.at(-1)!.id;
    const d = { operacaoId: opId, data: c.hoje, contasCriadas: 3, contasBanidas: 0, receita: 300, custoDireto: 50, observacao: '', consumos: [], contaReceitaId: brl, contaCustoId: brl };
    const r = salvarDia(op, d, c);
    expect(conta(r.estado, brl).saldoAtual).toBe(1250);
    const r2 = salvarDia(r.estado, { ...d, id: r.dia.id, receita: 100 }, c);
    expect(conta(r2.estado, brl).saldoAtual).toBe(1050);
    const vinc = r2.estado.transacoes.find((t) => t.vinculo === 'diaReceita')!;
    expect(() => excluirTransacao(r2.estado, vinc.id)).toThrow(/diário/);
    expect(conta(excluirDia(r2.estado, r.dia.id), brl).saldoAtual).toBe(1000);
  });
});

describe('backup', () => {
  it('mescla por id e descarta dias colidentes', () => {
    const { e } = base();
    const outro = estadoInicial(ctx());
    const importado: Estado = { ...outro, dias: outro.dias.map((d, i) => ({ ...d, id: `novo${i}`, operacaoId: e.operacoes[0]!.id })) };
    const r = mesclarEstados(e, { ...importado, operacoes: [] , categorias: [], insumos: []});
    expect(r.descartados).toBe(5);
    expect(r.estado.dias).toHaveLength(5);
  });
  it('integridade acusa referências quebradas', () => {
    const { e } = base();
    const quebrado: Estado = { ...e, cartoes: [{ ...e.cartoes[0]!, bancoPagadorId: 'nada' }] };
    expect(verificarIntegridade(quebrado)[0]).toMatch(/banco pagador/);
  });
  it('esquema rejeita campos estranhos e tipos errados', () => {
    const { e } = base();
    const bruto = JSON.parse(JSON.stringify(e)) as Record<string, unknown>;
    expect(validarEsquema({ ...bruto, hack: 1 }).ok).toBe(false);
    expect(validarEsquema({ ...bruto, contas: 'x' }).ok).toBe(false);
    expect(validarEsquema(bruto).ok).toBe(true);
  });
});

import { importarExtrato } from './extrato';

describe('importação de extrato', () => {
  const linhas = [
    { linha: { data: '2026-03-10', valor: -100, descricao: 'Mercado', idExterno: 'a1' } },
    { linha: { data: '2026-03-11', valor: 250, descricao: 'Pix' } },
  ];
  it('lança ganhos e gastos e não duplica ao importar de novo', () => {
    const { e, c, brl } = base();
    const r = importarExtrato(e, { destino: { tipo: 'banco', id: brl }, linhas, manterSaldo: false }, c);
    expect(r).toMatchObject({ importadas: 2, duplicadas: 0 });
    expect(conta(r.estado, brl).saldoAtual).toBe(1150);
    expect(r.estado.transacoes.filter((t) => t.importId).map((t) => t.tipo).sort()).toEqual(['despesa', 'receita']);
    const de = importarExtrato(r.estado, { destino: { tipo: 'banco', id: brl }, linhas, manterSaldo: false }, c);
    expect(de).toMatchObject({ importadas: 0, duplicadas: 2 });
  });
  it('manter saldo corrige o saldo inicial; cartão ignora créditos; categoria define o grupo', () => {
    const { e, c, brl, cartao } = base();
    const cat = catId(e, 'Proxy', 'operacional');
    const r = importarExtrato(e, { destino: { tipo: 'banco', id: brl }, linhas: [{ ...linhas[0]!, categoriaId: cat }, linhas[1]!], manterSaldo: true }, c);
    expect(conta(r.estado, brl).saldoAtual).toBe(1000);
    expect(r.estado.transacoes.find((t) => t.categoriaId === cat)?.escopo).toBe('operacional');
    const k = importarExtrato(e, { destino: { tipo: 'cartao', id: cartao }, linhas, manterSaldo: false }, c);
    expect(k).toMatchObject({ importadas: 1, ignoradas: 1 });
    expect(k.estado.faturas[0]?.total).toBe(100);
    expect(() => importarExtrato(e, { destino: { tipo: 'banco', id: brl }, linhas: [], manterSaldo: false }, c)).toThrow();
  });
});
