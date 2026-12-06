/**
 * Verificação semântica (referências e regras) de um estado inteiro.
 * Usada na importação de backup e na abertura do cofre, depois do esquema.
 */
import type { Estado } from '@/types/domain';

export function verificarIntegridade(e: Estado): string[] {
  const erros: string[] = [];
  const ids = <T extends { id: string }>(l: readonly T[]) => new Set(l.map((x) => x.id));
  const contas = ids(e.contas);
  const cartoes = ids(e.cartoes);
  const faturas = ids(e.faturas);
  const categorias = ids(e.categorias);
  const operacoes = ids(e.operacoes);
  const dias = ids(e.dias);
  const insumos = ids(e.insumos);
  const gateways = ids(e.gateways);
  const transacoes = ids(e.transacoes);
  const moedaConta = new Map(e.contas.map((c) => [c.id, c.moeda]));

  const unicos = (rotulo: string, l: readonly { id: string }[]) => {
    if (new Set(l.map((x) => x.id)).size !== l.length) erros.push(`${rotulo}: ids duplicados`);
  };
  unicos('contas', e.contas); unicos('cartões', e.cartoes); unicos('faturas', e.faturas); unicos('categorias', e.categorias);
  unicos('transações', e.transacoes); unicos('assinaturas', e.assinaturas); unicos('insumos', e.insumos);
  unicos('movimentos', e.movimentos); unicos('operações', e.operacoes); unicos('dias', e.dias); unicos('gateways', e.gateways);

  for (const c of e.cartoes) if (!contas.has(c.bancoPagadorId)) erros.push(`cartão ${c.nome}: banco pagador inexistente`);
  for (const f of e.faturas) if (!cartoes.has(f.cartaoId)) erros.push(`fatura ${f.id}: cartão inexistente`);

  for (const t of e.transacoes) {
    const r = `transação ${t.id}`;
    if (t.tipo !== 'ajuste' && !(t.valor > 0)) erros.push(`${r}: valor deve ser > 0`);
    if (t.origem === 'banco') {
      if (!t.contaId || !contas.has(t.contaId)) erros.push(`${r}: conta inexistente`);
      else if (moedaConta.get(t.contaId) !== t.moeda) erros.push(`${r}: moeda diferente da conta`);
    } else {
      if (!t.cartaoId || !cartoes.has(t.cartaoId)) erros.push(`${r}: cartão inexistente`);
      if (!t.faturaId || !faturas.has(t.faturaId)) erros.push(`${r}: fatura inexistente`);
      if (t.tipo !== 'despesa') erros.push(`${r}: cartão só aceita despesa`);
    }
    if (t.tipo === 'transferencia' && t.vinculo !== 'pagamentoFatura') {
      if (!t.contaDestinoId || !contas.has(t.contaDestinoId)) erros.push(`${r}: conta de destino inexistente`);
      else if (moedaConta.get(t.contaDestinoId) !== t.moeda) erros.push(`${r}: transferência entre moedas`);
    }
    if (t.categoriaId && !categorias.has(t.categoriaId)) erros.push(`${r}: categoria inexistente`);
    if (t.operacaoId && !operacoes.has(t.operacaoId)) erros.push(`${r}: operação inexistente`);
    if (t.diaOperacaoId && !dias.has(t.diaOperacaoId)) erros.push(`${r}: dia de operação inexistente`);
    if (t.gatewayId) {
      if (!gateways.has(t.gatewayId)) erros.push(`${r}: gateway inexistente`);
      else if (t.tipo !== 'receita' && t.tipo !== 'despesa') erros.push(`${r}: gateway só em receita ou saque (despesa)`);
    }
    if (erros.length > 50) break;
  }

  const chaveDia = new Set<string>();
  for (const d of e.dias) {
    if (!operacoes.has(d.operacaoId)) erros.push(`dia ${d.data}: operação inexistente`);
    const k = `${d.operacaoId}|${d.data}`;
    if (chaveDia.has(k)) erros.push(`dia ${d.data}: duplicado na mesma operação`);
    chaveDia.add(k);
  }
  for (const m of e.movimentos) {
    if (!insumos.has(m.insumoId)) erros.push(`movimento ${m.id}: insumo inexistente`);
    if (m.transacaoId && !transacoes.has(m.transacaoId)) erros.push(`movimento ${m.id}: transação inexistente`);
    if (m.diaOperacaoId && !dias.has(m.diaOperacaoId)) erros.push(`movimento ${m.id}: dia inexistente`);
    if (m.tipo !== 'ajuste' && !(m.quantidade > 0)) erros.push(`movimento ${m.id}: quantidade deve ser > 0`);
  }
  for (const a of e.assinaturas) {
    if (!categorias.has(a.categoriaId)) erros.push(`assinatura ${a.nome}: categoria inexistente`);
    const alvo = a.origemPagamento.tipo === 'banco' ? contas : cartoes;
    if (!alvo.has(a.origemPagamento.id)) erros.push(`assinatura ${a.nome}: origem de pagamento inexistente`);
  }
  for (const c of e.contasIg) if (!operacoes.has(c.operacaoId)) erros.push(`conta IG ${c.handle}: operação inexistente`);
  return erros.slice(0, 50);
}
