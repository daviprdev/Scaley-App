import { useMemo, useState } from 'react';
import type { Escopo, Moeda } from '@/types/domain';
import { comparativoMensal, despesasPorCategoria, filtrarTransacoes, totaisPorMoeda, type FiltrosRelatorio } from '@/lib/calc/relatorio';
import { intervaloMeses, mesDe, somarDias, somarMeses } from '@/lib/calc/datas';
import { gerarCSV } from '@/lib/csv';
import { baixarArquivo } from '@/lib/arquivo';
import { data, mesAno, moeda, pct } from '@/lib/format';
import { useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { mapaPorId, rotuloOrigem } from '@/store/visoes';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Campo, Selecao } from '@/components/ui/Campo';
import { Filtros } from '@/components/ui/Filtros';
import { Valor } from '@/components/ui/Valor';
import { Icone } from '@/components/ui/Icone';
import { ROTULO_TIPO } from '@/lib/rotulos';

export default function Relatorios() {
  const e = useEstado();
  const hoje = hojeISO();
  const [de, setDe] = useState(somarDias(hoje, -29));
  const [ate, setAte] = useState(hoje);
  const [escopo, setEscopo] = useState<Escopo | ''>('');
  const [categoriaId, setCategoriaId] = useState('');
  const [contaId, setContaId] = useState('');
  const [operacaoId, setOperacaoId] = useState('');
  const [moedaComp, setMoedaComp] = useState<Moeda>('BRL');
  const categorias = mapaPorId(e.categorias);
  const contas = mapaPorId(e.contas);
  const cartoes = mapaPorId(e.cartoes);
  const ops = mapaPorId(e.operacoes);

  const filtros: FiltrosRelatorio = { de, ate, escopo: escopo || undefined, categoriaId: categoriaId || undefined, contaId: contaId || undefined, operacaoId: operacaoId || undefined };
  const ts = useMemo(() => filtrarTransacoes(e.transacoes, filtros).sort((a, b) => a.data.localeCompare(b.data)), [e.transacoes, JSON.stringify(filtros)]); // eslint-disable-line react-hooks/exhaustive-deps
  const totais = totaisPorMoeda(ts);
  const porCat = despesasPorCategoria(ts, 'BRL');
  const mesesComp = intervaloMeses(somarMeses(mesDe(hoje), -5), mesDe(hoje));
  const filtrosSemData = { ...filtros, de: '0000-01-01', ate: '9999-12-31' };
  const comp = comparativoMensal(filtrarTransacoes(e.transacoes, filtrosSemData), mesesComp, moedaComp);

  function exportar() {
    const linhas = [
      ['data', 'escopo', 'tipo', 'descricao', 'categoria', 'origem', 'operacao', 'moeda', 'valor'],
      ...ts.map((t) => [t.data, t.escopo, ROTULO_TIPO[t.tipo], t.descricao, categorias.get(t.categoriaId ?? '')?.nome ?? '', rotuloOrigem(t, contas, cartoes), ops.get(t.operacaoId ?? '')?.nome ?? '', t.moeda, t.valor]),
    ];
    baixarArquivo(`relatorio-${de}-a-${ate}.csv`, gerarCSV(linhas), 'text/csv;charset=utf-8');
  }

  const resumoFiltro = `${data(de)} a ${data(ate)}${escopo ? ` · ${escopo}` : ''}`;

  return (
    <Pagina titulo="Relatórios" acoes={<button type="button" className="btn-secundario" onClick={exportar} disabled={!ts.length}><Icone nome="backup" tamanho={18} /> Exportar CSV</button>}>
      <Filtros resumo={resumoFiltro}>
        <Campo rotulo="De" type="date" value={de} onChange={(ev) => setDe(ev.target.value)} />
        <Campo rotulo="Até" type="date" value={ate} onChange={(ev) => setAte(ev.target.value)} />
        <Selecao rotulo="Escopo" value={escopo} onChange={(ev) => setEscopo(ev.target.value as Escopo | '')}>
          <option value="">Todos</option><option value="pessoal">Pessoal</option><option value="operacional">Operacional</option>
        </Selecao>
        <Selecao rotulo="Categoria" value={categoriaId} onChange={(ev) => setCategoriaId(ev.target.value)}>
          <option value="">Todas</option>
          {e.categorias.filter((c) => !escopo || c.escopo === escopo).map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.escopo})</option>)}
        </Selecao>
        <Selecao rotulo="Banco" value={contaId} onChange={(ev) => setContaId(ev.target.value)}>
          <option value="">Todos</option>
          {e.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Selecao>
        <Selecao rotulo="Operação" value={operacaoId} onChange={(ev) => setOperacaoId(ev.target.value)}>
          <option value="">Todas</option>
          {e.operacoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </Selecao>
      </Filtros>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(['BRL', 'USDT'] as const).map((m) => (
          <section key={m} className="cartao p-4" aria-label={`Totais em ${m}`}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-fraco">{m}</h2>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-xs text-fraco">Entradas (receitas)</dt><dd><Valor v={totais[m].entradas} m={m} modo="neutro" /></dd></div>
              <div><dt className="text-xs text-fraco">Saídas (despesas)</dt><dd><Valor v={totais[m].saidas} m={m} modo="neutro" /></dd></div>
              <div><dt className="text-xs text-fraco">Resultado</dt><dd><Valor v={totais[m].resultado} m={m} modo="sinal" className="font-semibold" /></dd></div>
              <div><dt className="text-xs text-fraco">Ajustes (à parte)</dt><dd><Valor v={totais[m].ajustes} m={m} modo="sinal" /></dd></div>
            </dl>
            <p className="mt-2 text-xs text-fraco">{totais[m].quantidade} lançamentos · transferências não contam</p>
          </section>
        ))}
      </div>

      <Secao titulo="Despesas por categoria (BRL)">
        {porCat.length === 0 ? <p className="cartao p-3 text-sm text-fraco">Sem despesas no filtro.</p> : (
          <ul className="cartao divide-y divide-borda">
            {porCat.map((c) => (
              <li key={c.categoriaId ?? 'sem'} className="flex items-center justify-between gap-2 p-3 text-sm">
                <span className="truncate">{c.categoriaId ? `${categorias.get(c.categoriaId)?.icone ?? ''} ${categorias.get(c.categoriaId)?.nome ?? '?'}` : 'Sem categoria'}</span>
                <Valor v={c.total} modo="neutro" />
              </li>
            ))}
          </ul>
        )}
      </Secao>

      <Secao titulo="Comparativo mês a mês (6 meses)" acoes={<Selecao rotulo="Moeda" className="w-32" value={moedaComp} onChange={(ev) => setMoedaComp(ev.target.value as Moeda)}><option value="BRL">BRL</option><option value="USDT">USDT</option></Selecao>}>
        <p className="mb-2 text-xs text-fraco">Usa os mesmos filtros (exceto período).</p>
        <ul className="cartao divide-y divide-borda">
          <li className="hidden grid-cols-5 gap-2 px-3 py-2 text-xs uppercase tracking-wide text-fraco sm:grid" aria-hidden>
            <span>Mês</span><span className="text-right">Receitas</span><span className="text-right">Despesas</span><span className="text-right">Resultado</span><span className="text-right">Δ despesas</span>
          </li>
          {comp.map((l) => (
            <li key={l.mes} className="grid grid-cols-2 gap-2 p-3 text-sm sm:grid-cols-5">
              <span className="font-medium">{mesAno(l.mes)}</span>
              <span className="text-right sm:order-none"><span className="text-xs text-fraco sm:hidden">receitas </span><span className="num">{moeda(l.receitas, moedaComp)}</span></span>
              <span className="text-right"><span className="text-xs text-fraco sm:hidden">despesas </span><span className="num">{moeda(l.despesas, moedaComp)}</span></span>
              <span className="text-right"><span className="text-xs text-fraco sm:hidden">resultado </span><Valor v={l.resultado} m={moedaComp} modo="sinal" /></span>
              <span className="col-span-2 text-right text-xs text-fraco sm:col-span-1 sm:text-sm"><span className="sm:hidden">Δ despesas </span><span className="num">{pct(l.variacaoDespesas)}</span></span>
            </li>
          ))}
        </ul>
      </Secao>
    </Pagina>
  );
}
