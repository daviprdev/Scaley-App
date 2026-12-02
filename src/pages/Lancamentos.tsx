import { useMemo, useState } from 'react';
import type { Escopo } from '@/types/domain';
import { excluirTransacao } from '@/domain/financeiro';
import { filtrarTransacoes } from '@/lib/calc/relatorio';
import { mesDe, somarMeses, dataNoMes, diasNoMes } from '@/lib/calc/datas';
import { data, mesAno } from '@/lib/format';
import { executar, useEscopo, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { mapaPorId, rotuloOrigem, valorAssinado } from '@/store/visoes';
import { Pagina } from '@/components/ui/Pagina';
import { Lista } from '@/components/ui/Lista';
import { Selecao } from '@/components/ui/Campo';
import { Filtros } from '@/components/ui/Filtros';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { confirmar } from '@/components/ui/confirmacao';
import { abrirLancamento } from '@/store/lancamento';
import { LinhaTransacao } from '@/components/LinhaTransacao';
import { ROTULO_TIPO } from '@/lib/rotulos';

export default function Lancamentos() {
  const e = useEstado();
  const escopoAtual = useEscopo();
  const [escopo, setEscopo] = useState<Escopo | 'todos'>(escopoAtual);
  const [mes, setMes] = useState(mesDe(hojeISO()));
  const meses = useMemo(() => Array.from({ length: 18 }, (_, i) => somarMeses(mesDe(hojeISO()), -i)), []);
  const contas = mapaPorId(e.contas);
  const cartoes = mapaPorId(e.cartoes);
  const categorias = mapaPorId(e.categorias);

  const itens = useMemo(() => {
    const [a, m] = mes.split('-').map(Number) as [number, number];
    return filtrarTransacoes(e.transacoes, {
      de: dataNoMes(mes, 1),
      ate: dataNoMes(mes, diasNoMes(a, m)),
      escopo: escopo === 'todos' ? undefined : escopo,
    }).sort((x, y) => y.data.localeCompare(x.data) || y.criadoEm.localeCompare(x.criadoEm));
  }, [e.transacoes, mes, escopo]);

  async function excluir(id: string) {
    const t = e.transacoes.find((x) => x.id === id);
    if (!t) return;
    const ok = await confirmar({
      titulo: t.origem === 'cartao' ? 'Estornar compra?' : 'Excluir lançamento?',
      texto:
        t.vinculo === 'compraInsumo'
          ? 'A entrada de estoque desta compra também será revertida.'
          : t.origem === 'cartao'
            ? 'O valor sai da fatura e o limite volta.'
            : 'O saldo da conta será revertido.',
      confirmar: t.origem === 'cartao' ? 'Estornar' : 'Excluir',
      perigo: true,
    });
    if (ok) executar((est) => excluirTransacao(est, id), t.origem === 'cartao' ? 'Compra estornada.' : 'Lançamento excluído.');
  }

  return (
    <Pagina titulo="Lançamentos" acoes={<button type="button" className="btn-primario" onClick={() => abrirLancamento()}>Novo</button>}>
      <Filtros resumo={`${mesAno(mes)} · ${escopo === 'todos' ? 'todos' : escopo}`}>
        <Selecao rotulo="Mês" value={mes} onChange={(ev) => setMes(ev.target.value)}>
          {meses.map((m) => (
            <option key={m} value={m}>{mesAno(m)}</option>
          ))}
        </Selecao>
        <Selecao rotulo="Escopo" value={escopo} onChange={(ev) => setEscopo(ev.target.value as Escopo | 'todos')}>
          <option value="pessoal">Pessoal</option>
          <option value="operacional">Operacional</option>
          <option value="todos">Todos</option>
        </Selecao>
      </Filtros>

      {itens.length === 0 ? (
        <Vazio icone="lista" titulo="Nenhum lançamento neste filtro" acao={<button type="button" className="btn-primario" onClick={() => abrirLancamento()}>Lançar agora</button>} />
      ) : (
        <Lista
          rotulo="Lançamentos"
          itens={itens}
          chave={(t) => t.id}
          ordemInicial={{ chave: 'data', desc: true }}
          colunas={[
            { chave: 'data', titulo: 'Data', render: (t) => <span className="num">{data(t.data)}</span>, ordenar: (t) => t.data + t.criadoEm, classe: 'w-[110px]' },
            { chave: 'desc', titulo: 'Descrição', render: (t) => t.descricao || categorias.get(t.categoriaId ?? '')?.nome || ROTULO_TIPO[t.tipo], ordenar: (t) => t.descricao },
            { chave: 'cat', titulo: 'Categoria', render: (t) => categorias.get(t.categoriaId ?? '')?.nome ?? '—', ordenar: (t) => categorias.get(t.categoriaId ?? '')?.nome ?? '' },
            { chave: 'origem', titulo: 'Origem', render: (t) => rotuloOrigem(t, contas, cartoes), ordenar: (t) => rotuloOrigem(t, contas, cartoes) },
            { chave: 'tipo', titulo: 'Tipo', render: (t) => ROTULO_TIPO[t.tipo], ordenar: (t) => t.tipo, classe: 'w-[120px]' },
            { chave: 'valor', titulo: 'Valor', render: (t) => <Valor v={valorAssinado(t)} m={t.moeda} modo={t.tipo === 'transferencia' ? 'neutro' : 'sinal'} />, ordenar: (t) => valorAssinado(t), direita: true, classe: 'w-[150px]' },
          ]}
          cartao={(t) => <LinhaTransacao t={t} contas={contas} cartoes={cartoes} categorias={categorias} compacta={false} />}
          acoes={[
            { rotulo: 'Editar', icone: 'editar', aoClicar: (t) => abrirLancamento({ editarId: t.id }), oculta: (t) => (t.tipo !== 'despesa' && t.tipo !== 'receita') || (!!t.vinculo && t.vinculo !== 'assinatura') },
            { rotulo: 'Excluir', icone: 'lixo', perigo: true, aoClicar: (t) => void excluir(t.id), oculta: (t) => t.vinculo === 'diaReceita' || t.vinculo === 'diaCusto' },
          ]}
        />
      )}
    </Pagina>
  );
}
