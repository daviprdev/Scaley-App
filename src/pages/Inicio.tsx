/**
 * Painel inicial unificado (pessoal + operação, tudo no mesmo CPF).
 * Topo: botões de Gasto/Ganho, saldo (BRL, USDT e total estimado) e lucro por período.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Periodo } from '@/lib/calc/caixa';
import { mesDe, somarMeses } from '@/lib/calc/datas';
import { data, dataCurta, eixo, mesAno, moeda, numero, pct } from '@/lib/format';
import { F } from '@/lib/formulas';
import { useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { abrirLancamento } from '@/store/lancamento';
import { mapaPorId, visaoInicio } from '@/store/visoes';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Explicacao, Metrica } from '@/components/ui/Metrica';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Selo } from '@/components/ui/Selo';
import { SeloStatus, SelosSaude } from '@/components/SeloSaude';
import { LinhaTransacao } from '@/components/LinhaTransacao';

export function Inicio() {
  const e = useEstado();
  const hoje = hojeISO();
  const navegar = useNavigate();
  const [tipoPeriodo, setTipoPeriodo] = useState<Periodo['tipo']>('mes');
  const [mes, setMes] = useState(mesDe(hoje));
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const periodo: Periodo = tipoPeriodo === 'mes' ? { tipo: 'mes', mes } : tipoPeriodo === 'ano' ? { tipo: 'ano', ano } : { tipo: 'total' };
  const v = useMemo(() => visaoInicio(e, hoje, periodo), [e, hoje, tipoPeriodo, mes, ano]); // eslint-disable-line react-hooks/exhaustive-deps
  const meses = useMemo(() => Array.from({ length: 24 }, (_, i) => somarMeses(mesDe(hoje), -i)), [hoje]);
  const contas = mapaPorId(e.contas);
  const cartoes = mapaPorId(e.cartoes);
  const categorias = mapaPorId(e.categorias);
  const rotuloPeriodo = tipoPeriodo === 'mes' ? mesAno(mes) : tipoPeriodo === 'ano' ? String(ano) : 'todo o histórico';
  const g = v.globais;
  const op = v.operacional;
  const r = op?.resumo;

  return (
    <Pagina titulo={e.perfil.apelido ? `Olá, ${e.perfil.apelido}` : 'Início'} subtitulo={`Hoje, ${data(hoje)}`}>
      {/* Lançar em 1 toque */}
      <div className="mb-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => abrirLancamento({ tipo: 'despesa' })} className="flex min-h-[64px] items-center justify-center gap-2 rounded-raio border-2 border-[color:var(--negativo)] bg-surface text-lg font-bold text-neg hover:bg-surface2">
          <span aria-hidden className="text-2xl leading-none">−</span> Gasto
        </button>
        <button type="button" onClick={() => abrirLancamento({ tipo: 'receita' })} className="flex min-h-[64px] items-center justify-center gap-2 rounded-raio border-2 border-[color:var(--positivo)] bg-surface text-lg font-bold text-pos hover:bg-surface2">
          <span aria-hidden className="text-2xl leading-none">+</span> Ganho
        </button>
      </div>
      {e.contas.length === 0 && (
        <Vazio icone="banco" titulo="Cadastre seu primeiro banco" acao={<Link to="/bancos" className="btn-primario">Cadastrar banco</Link>}>
          Com um banco cadastrado você já lança gastos e ganhos pelos botões acima.
        </Vazio>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Saldo: BRL + USDT + total estimado */}
        <section className="cartao min-w-0 p-4" aria-label="Saldo">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-fraco">Saldo</h2>
            <Explicacao titulo="Saldo" formula={`${F.saldoBRL}; ${F.saldoUSDT}; total estimado = BRL + USDT × cotação manual`} periodo="agora" />
          </div>
          <p className="metrica-valor text-2xl font-semibold sm:text-3xl"><Valor v={g.saldoBRL} /></p>
          <p className="metrica-valor mt-1 text-sm text-fraco"><Valor v={g.saldoUSDT} m="USDT" /> {e.config.cotacaoUsdt > 0 && <span>· cotação <span className="num">{numero(e.config.cotacaoUsdt, 2)}</span></span>}</p>
          <div className="mt-3 border-t border-borda pt-2">
            <p className="text-xs text-fraco">Total estimado em BRL</p>
            {v.totalEstimado === null ? (
              <Link to="/configuracoes" className="text-sm underline">Defina a cotação do USDT para somar</Link>
            ) : (
              <p className="metrica-valor text-xl font-bold"><span className={`num ${v.totalEstimado >= 0 ? 'text-pos' : 'text-neg'}`}>{moeda(v.totalEstimado)}</span></p>
            )}
          </div>
        </section>

        {/* Lucro por período */}
        <section className="cartao min-w-0 p-4" aria-label="Lucro">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-fraco">Lucro · {rotuloPeriodo}</h2>
            <Explicacao titulo="Lucro" formula="ganhos − gastos (BRL). Ganhos = receitas + receita do diário sem lançamento no banco; gastos = despesas (banco e cartão) + custo direto do diário sem lançamento. Transferências e pagamentos de fatura não contam." periodo={`${data(v.periodo.de)} a ${data(v.periodo.ate)}`} />
          </div>
          <div role="radiogroup" aria-label="Período do lucro" className="mt-1 flex flex-wrap gap-2">
            {(['mes', 'ano', 'total'] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={tipoPeriodo === t} className="chip" onClick={() => setTipoPeriodo(t)}>
                {t === 'mes' ? 'Mês' : t === 'ano' ? 'Ano' : 'Total'}
              </button>
            ))}
            {tipoPeriodo === 'mes' && (
              <select aria-label="Mês" className="campo w-auto min-w-[8rem]" value={mes} onChange={(ev) => setMes(ev.target.value)}>
                {meses.map((m) => <option key={m} value={m}>{mesAno(m)}</option>)}
              </select>
            )}
            {tipoPeriodo === 'ano' && (
              <select aria-label="Ano" className="campo w-auto min-w-[6rem]" value={ano} onChange={(ev) => setAno(Number(ev.target.value))}>
                {v.anos.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            )}
          </div>
          <p className="metrica-valor mt-3 text-2xl font-semibold sm:text-3xl"><Valor v={v.lucroPeriodo.lucro} modo="sinal" /></p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-xs text-fraco">Ganhos</dt><dd><Valor v={v.lucroPeriodo.ganhos} modo="neutro" /></dd></div>
            <div><dt className="text-xs text-fraco">Gastos</dt><dd><Valor v={v.lucroPeriodo.gastos} modo="neutro" /></dd></div>
          </dl>
          {(v.lucroPeriodoUSDT.ganhos > 0 || v.lucroPeriodoUSDT.gastos > 0) && (
            <p className="mt-1 text-xs text-fraco">Em USDT (à parte): <Valor v={v.lucroPeriodoUSDT.lucro} m="USDT" modo="sinal" /></p>
          )}
        </section>
      </div>

      <Secao titulo="Hoje">
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
          <Metrica rotulo="Ganhos do dia" valor={<Valor v={v.hoje.ganhos} modo="neutro" />} formula="Σ receitas de hoje (BRL) + receita do diário sem lançamento no banco" periodo={data(hoje)} />
          <Metrica rotulo="Gastos do dia" valor={<Valor v={v.hoje.gastos} modo="neutro" />} formula="Σ despesas de hoje (banco e cartão, BRL) + custo direto do diário sem lançamento" periodo={data(hoje)} />
          <Metrica rotulo="Lucro do dia" valor={<Valor v={v.hoje.lucro} modo="sinal" />} formula="ganhos do dia − gastos do dia" periodo={data(hoje)} />
          <Metrica rotulo="Gasto médio/dia" valor={<Valor v={v.mediaGastoDia} modo="neutro" />} formula="Σ gastos dos últimos 30 dias ÷ 30" periodo="últimos 30 dias" detalhe={<span>no mês: <span className="num">{moeda(v.gastoMes)}</span></span>} />
        </div>
      </Secao>

      <Secao titulo={`Ganhos × gastos · ${rotuloPeriodo}`}>
        <figure className="cartao min-w-0 p-3">
          <figcaption className="sr-only">Ganhos e gastos por {v.serie.granularidade === 'dia' ? 'dia' : 'mês'} e lucro acumulado. Lucro no período: {moeda(v.lucroPeriodo.lucro)}.</figcaption>
          <div className="h-64 w-full min-w-0" aria-hidden>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart data={v.serie.pontos} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--borda)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="chave" tickFormatter={(k: string) => (v.serie.granularidade === 'dia' ? dataCurta(k) : mesAno(k))} tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }} stroke="var(--borda)" minTickGap={12} />
                <YAxis width={52} tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }} stroke="var(--borda)" tickFormatter={eixo} />
                <Tooltip
                  contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--borda)', borderRadius: 12, color: 'var(--texto)' }}
                  labelFormatter={(k: string) => (v.serie.granularidade === 'dia' ? data(k) : mesAno(k))}
                  formatter={(x: number, n: string) => [moeda(x), n]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ganhos" name="Ganhos" fill="var(--positivo)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="gastos" name="Gastos" fill="var(--negativo)" fillOpacity={0.75} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Line dataKey="lucroAcum" name="Lucro acumulado" stroke="var(--texto)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </Secao>

      {op && r && (
        <Secao titulo="Operação" acoes={<Link to="/operacoes" className="text-sm underline">Ver operações</Link>}>
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            <Metrica rotulo="Contas ativas" valor={<span className="num">{numero(op.diaRef?.contasAtivas ?? null)}</span>} formula={F.contasAtivas} periodo={op.diaRef ? data(op.diaRef.data) : 'sem dias'} />
            <Metrica rotulo="Churn 7d" valor={<span className="num">{pct(r.churnMedio7d)}</span>} formula={F.churn7d} periodo="últimos 7 dias lançados" />
            <Metrica rotulo="ROI acumulado" valor={<span className={`num ${r.roiAcum !== null && r.roiAcum < 0 ? 'text-neg' : ''}`}>{pct(r.roiAcum)}</span>} formula={F.roi} periodo={`${r.diasOperados} dias lançados`} />
            <Metrica rotulo="Payback" valor={<span className="num">{r.paybackDia ? data(r.paybackDia) : 'ainda não'}</span>} formula={F.payback} periodo="histórico das operações" />
            <Metrica rotulo="Custo por conta viva" valor={<Valor v={r.custoPorContaViva} modo="neutro" />} formula={F.custoContaViva} periodo="histórico das operações" />
            <Metrica rotulo="Contas mín. equilíbrio" valor={<span className="num">{r.contasMinimasEquilibrio === null ? 'sem equilíbrio' : numero(r.contasMinimasEquilibrio)}</span>} formula={F.contasMinimas} periodo="últimos 7 dias" detalhe={<span>custo fixo/dia <span className="num">{moeda(g.custoFixoDiario)}</span></span>} />
            <Metrica rotulo="Pós-reposição" valor={<Valor v={op.diaRef?.receitaLiquidaPosRepos ?? null} modo="sinal" />} formula={F.posRepos} periodo={op.diaRef ? data(op.diaRef.data) : 'sem dias'} />
            <Metrica rotulo="Custo de reposição/dia" valor={<Valor v={r.custoReposicaoDia} modo="neutro" />} formula={F.custoReposicao} periodo="últimos 7 dias" />
          </div>
          {op.alertas.length > 0 && (
            <ul className="cartao mt-3 flex flex-col gap-1 p-3 text-sm" role="status">
              {op.alertas.map((a) => <li key={a.codigo}><Selo tom="alerta" icone="alerta">{a.rotulo}</Selo> <span className="text-fraco">{a.descricao}</span></li>)}
            </ul>
          )}
          <ul className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
            {op.operacoes.map((o) => (
              <li key={o.operacao.id}>
                <button type="button" className="cartao flex w-full min-w-0 flex-col gap-2 p-3 text-left hover:bg-surface2" onClick={() => navegar(`/operacoes/${o.operacao.id}`)}>
                  <span className="flex w-full flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate font-semibold">{o.operacao.nome}</span><SeloStatus status={o.operacao.status} /></span>
                  <span className="grid w-full grid-cols-3 gap-2 text-xs text-fraco">
                    <span>Receita<br /><Valor v={o.resumo.receitaAcum} modo="neutro" className="text-sm text-texto" /></span>
                    <span>ROI<br /><span className={`num text-sm ${o.resumo.roiAcum !== null && o.resumo.roiAcum < 0 ? 'text-neg' : 'text-texto'}`}>{pct(o.resumo.roiAcum)}</span></span>
                    <span>Contas<br /><span className="num text-sm text-texto">{numero(o.resumo.contasAtivasAtual)}</span></span>
                  </span>
                  <SelosSaude alertas={o.alertas} vazio={o.resumo.diasOperados === 0} />
                </button>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Secao titulo="Estouro de teto (mês)">
          {v.estouros.length === 0 ? (
            <p className="cartao p-3 text-sm text-fraco">Nenhuma categoria passou do teto neste mês.</p>
          ) : (
            <ul className="cartao divide-y divide-borda">
              {v.estouros.map((x) => (
                <li key={x.categoria.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><Selo tom="alerta" icone="alerta">Teto</Selo><span className="truncate">{x.categoria.icone} {x.categoria.nome}</span></span>
                  <span className="text-right"><span className="num">{moeda(x.gasto)}</span><span className="block text-xs text-fraco">teto <span className="num">{moeda(x.teto)}</span> · <span className="num text-neg">+{moeda(x.excesso)}</span></span></span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
        <Secao titulo="Próximos vencimentos (30 dias)">
          {v.vencimentos.length === 0 ? (
            <p className="cartao p-3 text-sm text-fraco">Nada vencendo. Cadastre <Link className="underline" to="/assinaturas">assinaturas</Link> ou <Link className="underline" to="/cartoes">cartões</Link>.</p>
          ) : (
            <ul className="cartao divide-y divide-borda">
              {v.vencimentos.map((x) => (
                <li key={x.tipo + x.refId} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span className="min-w-0"><span className="block truncate">{x.nome}</span><span className="text-xs text-fraco">{x.tipo === 'fatura' ? 'Fatura' : 'Assinatura'} · <span className="num">{dataCurta(x.data)}</span>{x.data < hoje && <span className="font-semibold text-alerta"> · vencida</span>}</span></span>
                  <span className="num">{moeda(x.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      </div>

      <Secao titulo="Últimos lançamentos" acoes={<Link to="/lancamentos" className="text-sm underline">Ver todos</Link>}>
        {v.ultimas.length === 0 ? (
          <p className="cartao p-3 text-sm text-fraco">Nenhum lançamento ainda. Use os botões Gasto e Ganho no topo.</p>
        ) : (
          <ul className="cartao divide-y divide-borda">
            {v.ultimas.map((t) => <li key={t.id}><LinhaTransacao t={t} contas={contas} cartoes={cartoes} categorias={categorias} /></li>)}
          </ul>
        )}
      </Secao>
    </Pagina>
  );
}
