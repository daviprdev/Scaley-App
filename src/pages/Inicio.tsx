import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useEscopo, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { mapaPorId, visaoOperacional, visaoPessoal, type Globais } from '@/store/visoes';
import { data, dataCurta, moeda, numero, pct } from '@/lib/format';
import { F } from '@/lib/formulas';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Metrica } from '@/components/ui/Metrica';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Selo } from '@/components/ui/Selo';
import { GraficoAcumulado } from '@/components/GraficoAcumulado';
import { SeloStatus, SelosSaude } from '@/components/SeloSaude';
import { abrirLancamento } from '@/store/lancamento';
import { LinhaTransacao } from '@/components/LinhaTransacao';

export function Inicio() {
  const escopo = useEscopo();
  return escopo === 'pessoal' ? <DashboardPessoal /> : <DashboardOperacional />;
}

function Saldos({ g, cotacao }: { g: Globais; cotacao: number }) {
  return (
    <>
      <Metrica rotulo="Saldo BRL" valor={<Valor v={g.saldoBRL} />} formula={F.saldoBRL} periodo="agora" destaque />
      <Metrica
        rotulo="Saldo USDT"
        valor={<Valor v={g.saldoUSDT} m="USDT" />}
        formula={F.saldoUSDT}
        periodo="agora"
        destaque
        detalhe={
          g.equivalenciaUSDT === null ? (
            <Link to="/configuracoes" className="underline">Defina a cotação USDT</Link>
          ) : (
            <span>
              ≈ <span className="num">{moeda(g.equivalenciaUSDT)}</span> (estimativa a {numero(cotacao, 2)})
            </span>
          )
        }
      />
    </>
  );
}

function DashboardPessoal() {
  const e = useEstado();
  const hoje = hojeISO();
  const v = useMemo(() => visaoPessoal(e, hoje), [e, hoje]);
  const contas = mapaPorId(e.contas);
  const cartoes = mapaPorId(e.cartoes);
  const categorias = mapaPorId(e.categorias);

  if (e.contas.length === 0) {
    return (
      <Pagina titulo="Pessoal">
        <Vazio
          icone="banco"
          titulo="Comece cadastrando um banco"
          acao={
            <Link to="/bancos" className="btn-primario">
              Cadastrar banco
            </Link>
          }
        >
          Com pelo menos uma conta, você já consegue lançar despesas pessoais em 3 toques pelo botão +.
        </Vazio>
      </Pagina>
    );
  }

  return (
    <Pagina titulo="Pessoal" subtitulo={`Hoje, ${data(hoje)}`}>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
        <Saldos g={v.globais} cotacao={e.config.cotacaoUsdt} />
        <Metrica rotulo="Gasto do mês" valor={<Valor v={v.gastoMes} modo="neutro" />} formula={F.gastoMes} periodo={`mês de ${hoje.slice(5, 7)}/${hoje.slice(0, 4)}`} detalhe={v.gastoMesUSDT > 0 ? <span>+ <span className="num">{moeda(v.gastoMesUSDT, 'USDT')}</span></span> : undefined} />
        <Metrica rotulo="Runway" valor={<span className="num">{v.globais.runway === null ? '—' : `${numero(v.globais.runway)} dias`}</span>} formula={F.runway} periodo="burn dos últimos 30 dias (todos os escopos)" />
      </div>

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Secao titulo="Estouro por categoria">
          {v.estouros.length === 0 ? (
            <p className="cartao p-3 text-sm text-fraco">Nenhuma categoria passou do teto neste mês.</p>
          ) : (
            <ul className="cartao divide-y divide-borda">
              {v.estouros.map((x) => (
                <li key={x.categoria.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <Selo tom="alerta" icone="alerta">Teto</Selo>
                    <span className="truncate">{x.categoria.icone} {x.categoria.nome}</span>
                  </span>
                  <span className="text-right">
                    <span className="num">{moeda(x.gasto)}</span>
                    <span className="block text-xs text-fraco">
                      teto <span className="num">{moeda(x.teto)}</span> · <span className="num text-neg">+{moeda(x.excesso)}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Secao>

        <Secao titulo="Próximos vencimentos (30 dias)">
          {v.vencimentos.length === 0 ? (
            <p className="cartao p-3 text-sm text-fraco">
              Nada vencendo. Cadastre <Link className="underline" to="/assinaturas">assinaturas</Link> ou <Link className="underline" to="/cartoes">cartões</Link>.
            </p>
          ) : (
            <ul className="cartao divide-y divide-borda">
              {v.vencimentos.map((x) => (
                <li key={x.tipo + x.refId} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">{x.nome}</span>
                    <span className="text-xs text-fraco">
                      {x.tipo === 'fatura' ? 'Fatura' : 'Assinatura'} · <span className="num">{dataCurta(x.data)}</span>
                      {x.data < hoje && <span className="font-semibold text-alerta"> · vencida</span>}
                    </span>
                  </span>
                  <span className="num">{moeda(x.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      </div>

      <Secao titulo="Últimas transações" acoes={<Link to="/lancamentos" className="text-sm underline">Ver todas</Link>}>
        {v.ultimas.length === 0 ? (
          <Vazio icone="lista" titulo="Nenhuma transação pessoal ainda" acao={<button type="button" className="btn-primario" onClick={() => abrirLancamento()}>Lançar despesa</button>} />
        ) : (
          <ul className="cartao divide-y divide-borda">
            {v.ultimas.map((t) => (
              <li key={t.id}>
                <LinhaTransacao t={t} contas={contas} cartoes={cartoes} categorias={categorias} />
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </Pagina>
  );
}

function DashboardOperacional() {
  const e = useEstado();
  const hoje = hojeISO();
  const navegar = useNavigate();
  const v = useMemo(() => visaoOperacional(e, hoje), [e, hoje]);
  const d = v.diaRef;
  const r = v.resumo;
  const periodoDia = d ? `dia ${data(d.data)}${v.diaRefEhHoje ? ' (hoje)' : ' (último lançado)'}` : 'sem dias lançados';
  const periodoAcum = r.ultimaData ? `todo o histórico até ${data(r.ultimaData)} (${r.diasOperados} dias)` : 'sem dias lançados';
  const periodo7d = r.ultimaData ? `7 dias até ${data(r.ultimaData)}` : 'sem dados';

  if (e.operacoes.length === 0) {
    return (
      <Pagina titulo="Operacional">
        <Vazio icone="operacao" titulo="Crie sua primeira operação" acao={<Link to="/operacoes" className="btn-primario">Ir para operações</Link>}>
          Cada operação tem um diário: contas criadas, banidas, receita e custos do dia. É daí que saem ROI, churn e contas mínimas.
        </Vazio>
      </Pagina>
    );
  }

  return (
    <Pagina
      titulo="Operacional"
      subtitulo={d ? `Referência: ${data(d.data)}${v.diaRefEhHoje ? ' (hoje)' : ' — hoje ainda sem lançamento'}` : 'Nenhum dia lançado ainda'}
    >
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
        <Metrica
          rotulo="Receita do dia"
          valor={<Valor v={d?.receita ?? null} modo="neutro" />}
          formula={F.receitaDia}
          periodo={periodoDia}
          destaque
          detalhe={
            v.metaAtingida === null ? undefined : (
              <span>
                Meta <span className="num">{moeda(e.config.metaGlobal ?? 0)}</span>: <strong>{v.metaAtingida ? 'atingida' : 'abaixo'}</strong>
              </span>
            )
          }
        />
        <Metrica rotulo="Custo do dia" valor={<Valor v={d?.custoDia ?? null} modo="neutro" />} formula={F.custoDia} periodo={periodoDia} destaque />
        <Metrica rotulo="Lucro do dia" valor={<Valor v={d?.lucroDia ?? null} modo="sinal" />} formula={F.lucroDia} periodo={periodoDia} destaque />
        <Metrica rotulo="Líquida pós-reposição" valor={<Valor v={d?.receitaLiquidaPosRepos ?? null} modo="sinal" />} formula={F.posRepos} periodo={periodoDia} destaque />

        <Metrica rotulo="Contas ativas" valor={<span className="num">{numero(d?.contasAtivas ?? null)}</span>} formula={F.contasAtivas} periodo={periodoDia} />
        <Metrica rotulo="Churn 7d" valor={<span className="num">{pct(r.churnMedio7d)}</span>} formula={F.churn7d} periodo={periodo7d} />
        <Metrica rotulo="ROI acumulado" valor={<span className={`num ${r.roiAcum !== null && r.roiAcum < 0 ? 'text-neg' : ''}`}>{pct(r.roiAcum)}</span>} formula={F.roi} periodo={periodoAcum} />
        <Metrica rotulo="Payback" valor={<span className="num">{r.paybackDia ? data(r.paybackDia) : 'ainda não'}</span>} formula={F.payback} periodo={periodoAcum} />

        <Metrica rotulo="Custo por conta viva" valor={<Valor v={r.custoPorContaViva} modo="neutro" />} formula={F.custoContaViva} periodo={periodoAcum} />
        <Metrica rotulo="Contas mín. equilíbrio" valor={<span className="num">{r.contasMinimasEquilibrio === null ? 'sem equilíbrio' : numero(r.contasMinimasEquilibrio)}</span>} formula={F.contasMinimas} periodo={periodo7d} detalhe={<span>custo fixo/dia <span className="num">{moeda(v.globais.custoFixoDiario)}</span></span>} />
        <Metrica rotulo="Burn rate 30d" valor={<Valor v={v.globais.burn} modo="neutro" />} formula={F.burn} periodo="últimos 30 dias, todos os escopos, BRL" detalhe="por dia" />
        <Metrica rotulo="Runway" valor={<span className="num">{v.globais.runway === null ? '—' : `${numero(v.globais.runway)} dias`}</span>} formula={F.runway} periodo="saldo atual ÷ burn 30d" />

        <Saldos g={v.globais} cotacao={e.config.cotacaoUsdt} />
      </div>

      {v.alertas.length > 0 && (
        <div className="cartao mt-4 p-3" role="status">
          <p className="mb-2 text-sm font-semibold">Alertas do consolidado</p>
          <ul className="flex flex-col gap-1 text-sm">
            {v.alertas.map((a) => (
              <li key={a.codigo}>
                <Selo tom="alerta" icone="alerta">{a.rotulo}</Selo> <span className="text-fraco">{a.descricao}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Secao titulo="Acumulado">
        {v.serie.length ? <GraficoAcumulado serie={v.serie} /> : <Vazio titulo="Sem dias lançados" icone="operacao">Abra uma operação e lance o primeiro dia no diário.</Vazio>}
      </Secao>

      <Secao titulo="Operações" acoes={<Link to="/operacoes" className="text-sm underline">Gerenciar</Link>}>
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {v.operacoes.map((o) => (
            <li key={o.operacao.id}>
              <button type="button" className="cartao flex w-full min-w-0 flex-col gap-2 p-3 text-left hover:bg-surface2" onClick={() => navegar(`/operacoes/${o.operacao.id}`)}>
                <span className="flex w-full flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold">{o.operacao.nome}</span>
                  <SeloStatus status={o.operacao.status} />
                </span>
                <span className="grid w-full grid-cols-2 gap-2 text-xs text-fraco sm:grid-cols-3">
                  <span>Receita acum.<br /><Valor v={o.resumo.receitaAcum} modo="neutro" className="text-sm text-texto" /></span>
                  <span>ROI acum.<br /><span className={`num text-sm ${o.resumo.roiAcum !== null && o.resumo.roiAcum < 0 ? 'text-neg' : 'text-texto'}`}>{pct(o.resumo.roiAcum)}</span></span>
                  <span>Contas ativas<br /><span className="num text-sm text-texto">{numero(o.resumo.contasAtivasAtual)}</span></span>
                </span>
                <SelosSaude alertas={o.alertas} vazio={o.resumo.diasOperados === 0} />
              </button>
            </li>
          ))}
        </ul>
      </Secao>
    </Pagina>
  );
}
