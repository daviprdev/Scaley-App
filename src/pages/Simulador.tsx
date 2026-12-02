import { useMemo, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { EntradasSimulacao, Simulacao } from '@/types/domain';
import { excluirSimulacao, salvarSimulacao } from '@/domain/operacoes';
import { simular, validarEntradas, type ResultadoSimulacao } from '@/lib/calc/simulador';
import { arred2 } from '@/lib/calc/dinheiro';
import { calculadoraRoi } from '@/lib/calc/calculadora';
import { data, eixo, lerValor, moeda, numero, paraCampo, pct } from '@/lib/format';
import { executar, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { visaoOperacional } from '@/store/visoes';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Campo, CampoValor, Selecao } from '@/components/ui/Campo';
import { Metrica } from '@/components/ui/Metrica';
import { Valor } from '@/components/ui/Valor';
import { Icone } from '@/components/ui/Icone';

const PADRAO: EntradasSimulacao = { contasIniciais: 50, custoPorConta: 15, churnDiario: 0.08, receitaPorContaDia: 12, custoFixoDiario: 60, dias: 30 };

type Texto = Record<keyof EntradasSimulacao, string>;
const paraTexto = (x: EntradasSimulacao): Texto => ({
  contasIniciais: paraCampo(x.contasIniciais),
  custoPorConta: paraCampo(x.custoPorConta),
  churnDiario: paraCampo(Math.round(x.churnDiario * 10000) / 100),
  receitaPorContaDia: paraCampo(x.receitaPorContaDia),
  custoFixoDiario: paraCampo(x.custoFixoDiario),
  dias: String(x.dias),
});
const deTexto = (t: Texto): EntradasSimulacao => ({
  contasIniciais: lerValor(t.contasIniciais),
  custoPorConta: lerValor(t.custoPorConta),
  churnDiario: lerValor(t.churnDiario) / 100,
  receitaPorContaDia: lerValor(t.receitaPorContaDia),
  custoFixoDiario: lerValor(t.custoFixoDiario),
  dias: Number(t.dias),
});

export default function Simulador() {
  const e = useEstado();
  const [t, setT] = useState<Texto>(paraTexto(PADRAO));
  const [nome, setNome] = useState('');
  const [comparar, setComparar] = useState<[string, string]>(['atual', e.simulacoes[0]?.id ?? '']);
  const entradas = deTexto(t);
  const erros = validarEntradas(entradas);
  const r = useMemo(() => (erros.length ? null : simular(entradas)), [JSON.stringify(entradas), erros.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function usarReais() {
    const v = visaoOperacional(e, hojeISO());
    const res = v.resumo;
    setT(
      paraTexto({
        contasIniciais: res.contasAtivasAtual,
        custoPorConta: arred2(res.custoMedioConta7d ?? 0),
        churnDiario: res.churnMedio7d ?? 0,
        receitaPorContaDia: arred2(res.receitaPorContaVivaMedia ?? 0),
        custoFixoDiario: arred2(v.globais.custoFixoDiario),
        dias: 30,
      }),
    );
  }

  const set = (k: keyof Texto) => (ev: React.ChangeEvent<HTMLInputElement>) => setT((x) => ({ ...x, [k]: ev.target.value }));
  const cenario = (id: string): { nome: string; entradas: EntradasSimulacao; r: ResultadoSimulacao } | null => {
    if (id === 'atual') return r ? { nome: 'Cenário atual (não salvo)', entradas, r } : null;
    const s = e.simulacoes.find((x) => x.id === id);
    return s ? { nome: s.nome, entradas: s.entradas, r: simular(s.entradas) } : null;
  };

  return (
    <Pagina titulo="Calculadora de ROI" subtitulo="Calculadora rápida e simulação de operação. Nada é salvo até você salvar um cenário.">
      <CalculadoraSimples />

      <h2 className="mb-1 mt-8 text-lg font-bold">Simulação de operação</h2>
      <p className="mb-3 text-sm text-fraco">Projeção dia a dia sem reposição: a base de contas decai pelo churn.</p>
      <div className="cartao p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CampoValor rotulo="Contas iniciais" value={t.contasIniciais} onChange={set('contasIniciais')} placeholder="0" />
          <CampoValor rotulo="Custo por conta (R$)" value={t.custoPorConta} onChange={set('custoPorConta')} />
          <CampoValor rotulo="Churn diário esperado (%)" value={t.churnDiario} onChange={set('churnDiario')} placeholder="8" />
          <CampoValor rotulo="Receita por conta por dia (R$)" value={t.receitaPorContaDia} onChange={set('receitaPorContaDia')} />
          <CampoValor rotulo="Custo fixo diário (R$)" value={t.custoFixoDiario} onChange={set('custoFixoDiario')} />
          <Campo rotulo="Dias" type="number" inputMode="numeric" min={1} max={730} value={t.dias} onChange={set('dias')} numerico />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-secundario" onClick={usarReais}><Icone nome="operacao" tamanho={18} /> Usar dados reais (7d)</button>
          <button type="button" className="btn-fantasma" onClick={() => setT(paraTexto(PADRAO))}>Restaurar exemplo</button>
        </div>
        {erros.length > 0 && <ul className="mt-3 text-sm text-neg" role="alert">{erros.map((x) => <li key={x}>{x}</li>)}</ul>}
      </div>

      {r && (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            <Metrica rotulo="Ponto de prejuízo" valor={<span className="num">{r.pontoPrejuizo === null ? 'não ocorre' : `dia ${r.pontoPrejuizo}`}</span>} formula="primeiro dia com receita (contas × receita/conta) < custo fixo" periodo={`${entradas.dias} dias simulados`} destaque />
            <Metrica rotulo="Contas mín. equilíbrio" valor={<span className="num">{r.contasMinimasEquilibrio === null ? 'sem equilíbrio' : numero(r.contasMinimasEquilibrio)}</span>} formula="custoFixo ÷ (receita/conta − churn × custo/conta)" periodo="regime com reposição" destaque />
            <Metrica rotulo="ROI projetado" valor={<span className={`num ${r.roiProjetado !== null && r.roiProjetado < 0 ? 'text-neg' : ''}`}>{pct(r.roiProjetado)}</span>} formula="(receita total − custo total) ÷ custo total; custo inclui contas iniciais × custo/conta" periodo={`${entradas.dias} dias`} destaque />
            <Metrica rotulo="Lucro projetado" valor={<Valor v={r.lucroTotal} modo="sinal" />} formula="Σ receita − Σ custo fixo − investimento inicial" periodo={`${entradas.dias} dias`} destaque detalhe={r.diaPayback ? `payback no dia ${r.diaPayback}` : 'sem payback no período'} />
          </div>

          <Secao titulo="Projeção diária">
            <figure className="cartao min-w-0 p-3">
              <figcaption className="sr-only">Contas e lucro acumulado por dia</figcaption>
              <div className="h-60 w-full min-w-0" aria-hidden>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={r.dias} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="var(--borda)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="dia" tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }} stroke="var(--borda)" />
                    <YAxis yAxisId="l" width={56} tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }} stroke="var(--borda)" tickFormatter={eixo} />
                    <YAxis yAxisId="c" orientation="right" width={40} tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }} stroke="var(--borda)" />
                    <Tooltip contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--borda)', borderRadius: 12, color: 'var(--texto)' }} formatter={(v: number, n: string) => [n === 'Contas' ? numero(v, 1) : moeda(v), n]} labelFormatter={(l: number) => `Dia ${l}`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line yAxisId="l" dataKey="lucroAcum" name="Lucro acumulado" stroke="var(--texto)" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line yAxisId="c" dataKey="contas" name="Contas" stroke="var(--texto-fraco)" strokeDasharray="6 4" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>
            <details className="cartao mt-2 p-3">
              <summary className="min-h-toque cursor-pointer text-sm font-semibold">Tabela dia a dia</summary>
              <ul className="mt-2 divide-y divide-borda text-sm">
                {r.dias.map((d) => (
                  <li key={d.dia} className="grid grid-cols-3 gap-2 py-1 sm:grid-cols-5">
                    <span>Dia <span className="num">{d.dia}</span></span>
                    <span className="num text-right">{numero(d.contas, 1)} contas</span>
                    <span className="hidden text-right sm:block"><Valor v={d.receita} modo="neutro" /></span>
                    <span className="hidden text-right sm:block"><Valor v={d.lucro} modo="sinal" /></span>
                    <span className="text-right"><Valor v={d.lucroAcum} modo="sinal" /></span>
                  </li>
                ))}
              </ul>
            </details>
          </Secao>

          <Secao titulo="Salvar cenário">
            <form className="cartao flex flex-wrap items-end gap-2 p-3" onSubmit={(ev) => { ev.preventDefault(); if (executar((est, ctx) => salvarSimulacao(est, { nome, entradas }, ctx), 'Cenário salvo.')) setNome(''); }}>
              <Campo rotulo="Nome do cenário" className="min-w-[12rem] flex-1" value={nome} onChange={(ev) => setNome(ev.target.value)} maxLength={80} />
              <button type="submit" className="btn-primario" disabled={!nome.trim()}>Salvar</button>
            </form>
          </Secao>
        </>
      )}

      {e.simulacoes.length > 0 && (
        <Secao titulo="Comparar cenários">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1].map((i) => (
              <Selecao key={i} rotulo={`Cenário ${i + 1}`} value={comparar[i]} onChange={(ev) => setComparar((c) => (i === 0 ? [ev.target.value, c[1]] : [c[0], ev.target.value]))}>
                <option value="atual">Cenário atual</option>
                {e.simulacoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </Selecao>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {comparar.map((id, i) => <ColunaCenario key={i} c={cenario(id)} />)}
          </div>
          <ul className="cartao mt-3 divide-y divide-borda">
            {e.simulacoes.map((s: Simulacao) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span className="min-w-0"><span className="block truncate font-medium">{s.nome}</span><span className="text-xs text-fraco">salvo em {data(s.criadaEm.slice(0, 10))}</span></span>
                <span className="flex gap-1">
                  <button type="button" className="btn-secundario" onClick={() => setT(paraTexto(s.entradas))}>Carregar</button>
                  <button type="button" className="btn-fantasma px-2 text-neg" aria-label={`Excluir ${s.nome}`} onClick={() => executar((est) => excluirSimulacao(est, s.id), 'Cenário excluído.')}><Icone nome="lixo" tamanho={18} /></button>
                </span>
              </li>
            ))}
          </ul>
        </Secao>
      )}
    </Pagina>
  );
}

function ColunaCenario({ c }: { c: { nome: string; entradas: EntradasSimulacao; r: ResultadoSimulacao } | null }) {
  if (!c) return <div className="cartao p-3 text-sm text-fraco">Escolha um cenário válido.</div>;
  const linhas: [string, React.ReactNode][] = [
    ['Contas iniciais', <span className="num">{numero(c.entradas.contasIniciais)}</span>],
    ['Custo por conta', <span className="num">{moeda(c.entradas.custoPorConta)}</span>],
    ['Churn diário', <span className="num">{pct(c.entradas.churnDiario)}</span>],
    ['Receita/conta/dia', <span className="num">{moeda(c.entradas.receitaPorContaDia)}</span>],
    ['Custo fixo/dia', <span className="num">{moeda(c.entradas.custoFixoDiario)}</span>],
    ['Dias', <span className="num">{c.entradas.dias}</span>],
    ['Ponto de prejuízo', <span className="num">{c.r.pontoPrejuizo === null ? 'não ocorre' : `dia ${c.r.pontoPrejuizo}`}</span>],
    ['Contas mín. equilíbrio', <span className="num">{c.r.contasMinimasEquilibrio === null ? 'sem equilíbrio' : numero(c.r.contasMinimasEquilibrio)}</span>],
    ['ROI projetado', <span className="num">{pct(c.r.roiProjetado)}</span>],
    ['Lucro projetado', <Valor v={c.r.lucroTotal} modo="sinal" />],
  ];
  return (
    <section className="cartao p-3" aria-label={c.nome}>
      <h3 className="mb-2 truncate font-semibold">{c.nome}</h3>
      <dl className="divide-y divide-borda text-sm">
        {linhas.map(([k, v]) => <div key={k} className="flex justify-between gap-2 py-1"><dt className="text-fraco">{k}</dt><dd className="text-right">{v}</dd></div>)}
      </dl>
    </section>
  );
}

/** Calculadora direta: quanto investi, quanto voltou (e em quantos dias). */
function CalculadoraSimples() {
  const [investido, setInvestido] = useState('');
  const [retorno, setRetorno] = useState('');
  const [dias, setDias] = useState('');
  const inv = lerValor(investido);
  const ret = lerValor(retorno);
  const d = dias.trim() ? Number(dias) : null;
  const valido = inv >= 0 && ret >= 0 && Number.isFinite(inv) && Number.isFinite(ret) && (d === null || (Number.isInteger(d) && d > 0));
  const r = valido ? calculadoraRoi(inv, ret, d) : null;
  return (
    <section className="cartao p-4" aria-label="Calculadora simples de ROI">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CampoValor rotulo="Quanto investi (R$)" value={investido} onChange={(ev) => setInvestido(ev.target.value)} />
        <CampoValor rotulo="Quanto voltou (R$)" value={retorno} onChange={(ev) => setRetorno(ev.target.value)} />
        <Campo rotulo="Em quantos dias (opcional)" type="number" inputMode="numeric" min={1} value={dias} onChange={(ev) => setDias(ev.target.value)} numerico />
      </div>
      {r && investido.trim() && retorno.trim() ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm lg:grid-cols-5" aria-live="polite">
          <div><dt className="text-xs text-fraco">Lucro</dt><dd className="text-lg font-semibold"><Valor v={r.lucro} modo="sinal" /></dd></div>
          <div><dt className="text-xs text-fraco">ROI</dt><dd className={`num text-lg font-semibold ${r.roi !== null && r.roi < 0 ? 'text-neg' : ''}`}>{pct(r.roi)}</dd></div>
          <div><dt className="text-xs text-fraco">Multiplicador</dt><dd className="num text-lg font-semibold">{r.multiplicador === null ? '—' : `${numero(r.multiplicador, 2)}×`}</dd></div>
          <div><dt className="text-xs text-fraco">Retorno por dia</dt><dd className="text-lg font-semibold"><Valor v={r.retornoPorDia} modo="neutro" /></dd></div>
          <div><dt className="text-xs text-fraco">Payback</dt><dd className="num text-lg font-semibold">{r.paybackDias === null ? '—' : `${r.paybackDias} dias`}</dd></div>
        </dl>
      ) : (
        <p className="mt-3 text-sm text-fraco">ROI = (retorno − investido) ÷ investido. Preencha os dois valores.</p>
      )}
    </section>
  );
}
