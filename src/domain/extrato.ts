/** Importação de extrato: cada linha vira ganho/gasto no banco (ou compra no cartão), sem duplicar. */
import type { Escopo, Estado, OrigemTransacao } from '@/types/domain';
import { chaveImportacao, type LinhaExtrato } from '@/lib/extrato';
import { arred2 } from '@/lib/calc/dinheiro';
import { buscar, exigir, trocar, type Ctx } from './base';
import { recalcular } from './derivados';
import { lancar } from './financeiro';

export interface LinhaParaImportar {
  linha: LinhaExtrato;
  categoriaId?: string;
}

export interface DadosImportacao {
  destino: { tipo: OrigemTransacao; id: string };
  linhas: LinhaParaImportar[];
  /**
   * true: o saldo atual da conta já inclui esses lançamentos — o saldo inicial é corrigido
   * para o saldo atual não mudar. false: os lançamentos somam ao saldo atual.
   */
  manterSaldo: boolean;
}

export interface ResultadoImportacao {
  estado: Estado;
  importadas: number;
  duplicadas: number;
  ignoradas: number;
}

export function importarExtrato(e: Estado, d: DadosImportacao, ctx: Ctx): ResultadoImportacao {
  exigir(d.linhas.length > 0, 'Nenhuma linha selecionada.');
  exigir(d.linhas.length <= 5000, 'Arquivo grande demais: importe no máximo 5.000 linhas por vez.');
  if (d.destino.tipo === 'banco') {
    const c = buscar(e.contas, d.destino.id, 'Conta');
    exigir(c.ativa, 'A conta está arquivada.');
  } else {
    const k = buscar(e.cartoes, d.destino.id, 'Cartão');
    exigir(k.ativo, 'O cartão está arquivado.');
  }
  const existentes = new Set(e.transacoes.map((t) => t.importId).filter(Boolean));
  let estado = e;
  let importadas = 0;
  let duplicadas = 0;
  let ignoradas = 0;
  let efeito = 0;
  for (const { linha, categoriaId } of d.linhas) {
    const chave = chaveImportacao(d.destino.id, linha);
    if (existentes.has(chave)) {
      duplicadas++;
      continue;
    }
    if (d.destino.tipo === 'cartao' && linha.valor > 0) {
      ignoradas++; // pagamentos/estornos da fatura não são compras
      continue;
    }
    const cat = categoriaId ? buscar(estado.categorias, categoriaId, 'Categoria') : undefined;
    const escopo: Escopo = cat?.escopo ?? 'pessoal';
    estado = lancar(
      estado,
      {
        escopo,
        tipo: linha.valor > 0 ? 'receita' : 'despesa',
        valor: Math.abs(linha.valor),
        data: linha.data,
        categoriaId: cat?.id,
        origem: d.destino.tipo,
        contaId: d.destino.tipo === 'banco' ? d.destino.id : undefined,
        cartaoId: d.destino.tipo === 'cartao' ? d.destino.id : undefined,
        descricao: linha.descricao,
      },
      ctx,
      { importId: chave, permitirEstouro: true },
    ).estado;
    existentes.add(chave);
    efeito += linha.valor;
    importadas++;
  }
  if (d.manterSaldo && d.destino.tipo === 'banco' && importadas > 0) {
    const c = estado.contas.find((x) => x.id === d.destino.id)!;
    estado = recalcular({ ...estado, contas: trocar(estado.contas, { ...c, saldoInicial: arred2(c.saldoInicial - efeito) }) });
  }
  return { estado, importadas, duplicadas, ignoradas };
}
