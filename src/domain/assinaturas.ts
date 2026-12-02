/** Assinaturas recorrentes e sua geração idempotente por mês. */
import type { Assinatura, Escopo, Estado, OrigemTransacao } from '@/types/domain';
import { ciclosPendentes } from '@/lib/calc/assinaturas';
import { dataNoMes, mesDe, somarMeses } from '@/lib/calc/datas';
import { buscar, diaDoMes, exigir, nome, trocar, valorPositivo, ErroDominio, type Ctx } from './base';
import { lancar } from './financeiro';

export interface DadosAssinatura {
  nome: string;
  valor: number;
  escopo: Escopo;
  categoriaId: string;
  diaVencimento: number;
  origemPagamento: { tipo: OrigemTransacao; id: string };
}

function validar(e: Estado, d: DadosAssinatura) {
  const cat = buscar(e.categorias, d.categoriaId, 'Categoria');
  exigir(cat.escopo === d.escopo, 'A categoria é de outro escopo.');
  if (d.origemPagamento.tipo === 'banco') buscar(e.contas, d.origemPagamento.id, 'Conta');
  else buscar(e.cartoes, d.origemPagamento.id, 'Cartão');
  return {
    nome: nome(d.nome),
    valor: valorPositivo(d.valor),
    escopo: d.escopo,
    categoriaId: cat.id,
    diaVencimento: diaDoMes(d.diaVencimento, 'Dia de vencimento'),
    origemPagamento: { ...d.origemPagamento },
  };
}

/** primeiraCobranca 'esteMes' gera já neste mês quando o dia chegar; 'proximoMes' pula o mês atual. */
export function criarAssinatura(e: Estado, d: DadosAssinatura & { primeiraCobranca: 'esteMes' | 'proximoMes' }, ctx: Ctx): Estado {
  const mes = mesDe(ctx.hoje);
  const a: Assinatura = {
    id: ctx.novoId(),
    ...validar(e, d),
    ativa: true,
    ultimaGeracao: d.primeiraCobranca === 'esteMes' ? somarMeses(mes, -1) : mes,
  };
  return { ...e, assinaturas: [...e.assinaturas, a] };
}

export function editarAssinatura(e: Estado, d: DadosAssinatura & { id: string }): Estado {
  const a = buscar(e.assinaturas, d.id, 'Assinatura');
  return { ...e, assinaturas: trocar(e.assinaturas, { ...a, ...validar(e, d) }) };
}

/** Pausar impede geração. Ao retomar, meses pausados não são cobrados retroativamente. */
export function definirAssinaturaAtiva(e: Estado, id: string, ativa: boolean, ctx: Ctx): Estado {
  const a = buscar(e.assinaturas, id, 'Assinatura');
  let ultimaGeracao = a.ultimaGeracao;
  if (ativa && !a.ativa) {
    const mes = mesDe(ctx.hoje);
    const anterior = somarMeses(mes, -1);
    if (!ultimaGeracao || ultimaGeracao < anterior) ultimaGeracao = anterior;
  }
  return { ...e, assinaturas: trocar(e.assinaturas, { ...a, ativa, ultimaGeracao }) };
}

export function excluirAssinatura(e: Estado, id: string): Estado {
  buscar(e.assinaturas, id, 'Assinatura');
  return { ...e, assinaturas: e.assinaturas.filter((a) => a.id !== id) };
}

export interface ResultadoGeracao {
  estado: Estado;
  geradas: number;
  avisos: string[];
}

/** Gera os lançamentos devidos. Rodar duas vezes no mesmo dia não duplica nada. */
export function gerarAssinaturas(e: Estado, ctx: Ctx): ResultadoGeracao {
  let estado = e;
  let geradas = 0;
  const avisos: string[] = [];
  for (const a0 of e.assinaturas) {
    for (const ciclo of ciclosPendentes(a0, ctx.hoje)) {
      const a = estado.assinaturas.find((x) => x.id === a0.id)!;
      try {
        estado = lancar(
          estado,
          {
            escopo: a.escopo,
            tipo: 'despesa',
            valor: a.valor,
            data: dataNoMes(ciclo, a.diaVencimento),
            categoriaId: a.categoriaId,
            origem: a.origemPagamento.tipo,
            contaId: a.origemPagamento.tipo === 'banco' ? a.origemPagamento.id : undefined,
            cartaoId: a.origemPagamento.tipo === 'cartao' ? a.origemPagamento.id : undefined,
            descricao: `${a.nome} (${ciclo})`,
          },
          ctx,
          { vinculo: 'assinatura', assinaturaId: a.id, permitirEstouro: true },
        ).estado;
        estado = { ...estado, assinaturas: trocar(estado.assinaturas, { ...a, ultimaGeracao: ciclo }) };
        geradas++;
      } catch (err) {
        if (!(err instanceof ErroDominio)) throw err;
        avisos.push(`Assinatura "${a.nome}" (${ciclo}) não gerada: ${err.message}`);
        break;
      }
    }
  }
  return { estado, geradas, avisos };
}
