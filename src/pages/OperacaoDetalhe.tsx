import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { DiaOperacao, StatusOperacao } from '@/types/domain';
import {
  criarContaIg, definirDiaFechado, excluirContaIg, excluirDia, excluirOperacao, mudarStatusContaIg, mudarStatusOperacao, salvarDia,
} from '@/domain/operacoes';
import { data, lerValor, moeda, numero, paraCampo, pct } from '@/lib/format';
import { F } from '@/lib/formulas';
import { executar, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { consumoPorInsumo, disponivelInsumoParaDia, mapaPorId, previewDiaOperacao, visaoGlobais, visaoOperacao } from '@/store/visoes';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Metrica } from '@/components/ui/Metrica';
import { Modal } from '@/components/ui/Modal';
import { AreaTexto, Campo, CampoValor, Selecao } from '@/components/ui/Campo';
import { Lista } from '@/components/ui/Lista';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Selo } from '@/components/ui/Selo';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';
import { GraficoAcumulado } from '@/components/GraficoAcumulado';
import { SeloStatus, SelosSaude } from '@/components/SeloSaude';
import { ROTULO_STATUS } from '@/lib/rotulos';
import { LinhaTransacao } from '@/components/LinhaTransacao';
import { abrirLancamento } from '@/store/lancamento';
import { DialogoOperacao } from './Operacoes';

export default function OperacaoDetalhe() {
  const { id } = useParams();
  const e = useEstado();
  const navegar = useNavigate();
  const op = e.operacoes.find((o) => o.id === id);
  const [editar, setEditar] = useState(false);
  const [dia, setDia] = useState<DiaOperacao | 'novo' | null>(null);
  const fixo = useMemo(() => visaoGlobais(e, hojeISO()).custoFixoDiario, [e]);
  const v = useMemo(() => (op ? visaoOperacao(e, op, fixo) : null), [e, op, fixo]);

  if (!op || !v) return <Pagina titulo="Operação"><Vazio titulo="Operação não encontrada" acao={<Link to="/operacoes" className="btn-primario">Voltar</Link>} /></Pagina>;

  const r = v.resumo;
  const pAcum = r.ultimaData ? `histórico até ${data(r.ultimaData)} (${r.diasOperados} dias)` : 'sem dias';
  const p7 = r.ultimaData ? `7 dias até ${data(r.ultimaData)}` : 'sem dias';
  const diasDesc = [...v.serie].reverse();
  const registros = mapaPorId(e.dias.filter((d) => d.operacaoId === op.id).map((d) => ({ ...d, id: d.data })));
  const consumo = consumoPorInsumo(e, op.id);
  const vinculados = e.transacoes.filter((t) => t.operacaoId === op.id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 20);
  const contas = mapaPorId(e.contas);
  const cartoes = mapaPorId(e.cartoes);
  const categorias = mapaPorId(e.categorias);
  const sugereMorta = v.alertas.some((a) => a.codigo === 'sugereMorta') && op.status !== 'morta';

  async function excluirOp() {
    if (!op) return;
    const ok = await confirmar({ titulo: `Excluir ${op.nome}?`, texto: 'Remove a operação, todo o diário, consumos e lançamentos de caixa do diário. Para manter o histórico, prefira o status "Morta" ou "Encerrada".', perigo: true, confirmar: 'Excluir tudo' });
    if (ok && executar((est) => excluirOperacao(est, op.id), 'Operação excluída.')) navegar('/operacoes');
  }

  return (
    <Pagina
      titulo={op.nome}
      subtitulo={<span className="flex flex-wrap items-center gap-2"><Link to="/operacoes" className="underline">← Operações</Link><SeloStatus status={op.status} />{op.cliente && <span>{op.cliente}</span>}{op.nicho && <span>· {op.nicho}</span>}<span>· desde {data(op.dataInicio)}</span></span>}
      acoes={
        <>
          <button type="button" className="btn-primario" onClick={() => setDia('novo')}><Icone nome="adicionar" tamanho={18} /> Lançar dia</button>
          <button type="button" className="btn-secundario" onClick={() => setEditar(true)}><Icone nome="editar" tamanho={18} /> Editar</button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Selecao rotulo="Status" className="w-48" value={op.status} onChange={(ev) => executar((est, ctx) => mudarStatusOperacao(est, op.id, ev.target.value as StatusOperacao, ctx), 'Status atualizado.')}>
          {Object.entries(ROTULO_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Selecao>
        <SelosSaude alertas={v.alertas} vazio={r.diasOperados === 0} />
      </div>

      {sugereMorta && (
        <div className="cartao mb-4 flex flex-wrap items-center gap-3 border-[color:var(--alerta)] p-3 text-sm" role="alert">
          <Icone nome="alerta" className="text-alerta" />
          <span className="min-w-0 flex-1">ROI acumulado abaixo de −20% com 5+ dias lançados. Considere marcar como <strong>morta</strong> (o histórico continua contando).</span>
          <button type="button" className="btn-secundario" onClick={() => executar((est, ctx) => mudarStatusOperacao(est, op.id, 'morta', ctx), 'Operação marcada como morta.')}>Marcar como morta</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
        <Metrica rotulo="Receita acumulada" valor={<Valor v={r.receitaAcum} modo="neutro" />} formula={F.receitaAcum} periodo={pAcum} />
        <Metrica rotulo="Custo acumulado" valor={<Valor v={r.custoAcum} modo="neutro" />} formula={F.custoAcum} periodo={pAcum} />
        <Metrica rotulo="Lucro acumulado" valor={<Valor v={r.lucroAcum} modo="sinal" />} formula="receitaAcum − custoAcum" periodo={pAcum} />
        <Metrica rotulo="ROI acumulado" valor={<span className={`num ${r.roiAcum !== null && r.roiAcum < 0 ? 'text-neg' : ''}`}>{pct(r.roiAcum)}</span>} formula={F.roi} periodo={pAcum} detalhe={<span>Margem <span className="num">{pct(r.margemAcum)}</span></span>} />
        <Metrica rotulo="Payback" valor={<span className="num">{r.paybackDia ? data(r.paybackDia) : 'ainda não'}</span>} formula={F.payback} periodo={pAcum} />
        <Metrica rotulo="Contas ativas" valor={<span className="num">{numero(r.contasAtivasAtual)}</span>} formula={F.contasAtivas} periodo={r.ultimaData ? `até ${data(r.ultimaData)}` : 'sem dias'} />
        <Metrica rotulo="Churn 7d" valor={<span className="num">{pct(r.churnMedio7d)}</span>} formula={F.churn7d} periodo={p7} />
        <Metrica rotulo="Custo por conta viva" valor={<Valor v={r.custoPorContaViva} modo="neutro" />} formula={F.custoContaViva} periodo={pAcum} />
        <Metrica rotulo="Custo médio/conta 7d" valor={<Valor v={r.custoMedioConta7d} modo="neutro" />} formula={F.custoMedioConta} periodo={p7} />
        <Metrica rotulo="Custo de reposição/dia" valor={<Valor v={r.custoReposicaoDia} modo="neutro" />} formula={F.custoReposicao} periodo={p7} />
        <Metrica rotulo="Líquida pós-reposição" valor={<Valor v={r.receitaLiquidaPosRepos} modo="sinal" />} formula={F.posRepos} periodo={r.ultimaData ? `dia ${data(r.ultimaData)}` : 'sem dias'} />
        <Metrica rotulo="Contas mín. equilíbrio" valor={<span className="num">{r.contasMinimasEquilibrio === null ? 'sem equilíbrio' : numero(r.contasMinimasEquilibrio)}</span>} formula={F.contasMinimas} periodo={p7} detalhe="usa o custo fixo global" />
      </div>

      <Secao titulo="Acumulado">{v.serie.length ? <GraficoAcumulado serie={v.serie} /> : <Vazio titulo="Sem dias lançados" icone="operacao" acao={<button type="button" className="btn-primario" onClick={() => setDia('novo')}>Lançar primeiro dia</button>}>Lance contas criadas, banidas, receita e custos de cada dia.</Vazio>}</Secao>

      <Secao titulo="Diário" acoes={<button type="button" className="text-sm underline" onClick={() => setDia('novo')}>Lançar dia</button>}>
        {diasDesc.length === 0 ? (
          <p className="cartao p-3 text-sm text-fraco">Nenhum dia lançado.</p>
        ) : (
          <Lista
            rotulo="Diário da operação"
            itens={diasDesc}
            chave={(d) => d.data}
            ordemInicial={{ chave: 'data', desc: true }}
            colunas={[
              { chave: 'data', titulo: 'Data', render: (d) => <span className="flex items-center gap-1"><span className="num">{data(d.data)}</span>{registros.get(d.data)?.fechado && <Selo icone="cadeado">Fechado</Selo>}</span>, ordenar: (d) => d.data, classe: 'w-[170px]' },
              { chave: 'contas', titulo: 'Criadas/banidas', render: (d) => <span className="num">+{d.contasCriadas} / −{d.contasBanidas}</span>, classe: 'w-[130px]' },
              { chave: 'ativas', titulo: 'Ativas', render: (d) => <span className="num">{d.contasAtivas}</span>, ordenar: (d) => d.contasAtivas, direita: true, classe: 'w-[80px]' },
              { chave: 'receita', titulo: 'Receita', render: (d) => <Valor v={d.receita} modo="neutro" />, ordenar: (d) => d.receita, direita: true },
              { chave: 'custo', titulo: 'Custo', render: (d) => <Valor v={d.custoDia} modo="neutro" />, ordenar: (d) => d.custoDia, direita: true },
              { chave: 'lucro', titulo: 'Lucro', render: (d) => <Valor v={d.lucroDia} modo="sinal" />, ordenar: (d) => d.lucroDia, direita: true },
            ]}
            cartao={(d) => (
              <div className="flex flex-col gap-1 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-1 font-medium"><span className="num">{data(d.data)}</span>{registros.get(d.data)?.fechado && <Selo icone="cadeado">Fechado</Selo>}</span><Valor v={d.lucroDia} modo="sinal" /></div>
                <div className="flex flex-wrap gap-x-3 text-xs text-fraco"><span>contas <span className="num">+{d.contasCriadas}/−{d.contasBanidas}</span> → <span className="num">{d.contasAtivas}</span></span><span>receita <span className="num">{moeda(d.receita)}</span></span><span>custo <span className="num">{moeda(d.custoDia)}</span></span></div>
              </div>
            )}
            acoes={[
              { rotulo: 'Editar', icone: 'editar', oculta: (d) => !!registros.get(d.data)?.fechado, aoClicar: (d) => setDia(e.dias.find((x) => x.operacaoId === op.id && x.data === d.data) ?? null) },
              { rotulo: 'Fechar', icone: 'cadeado', oculta: (d) => !!registros.get(d.data)?.fechado, aoClicar: (d) => { const x = e.dias.find((y) => y.operacaoId === op.id && y.data === d.data); if (x) executar((est) => definirDiaFechado(est, x.id, true), 'Dia fechado.'); } },
              { rotulo: 'Reabrir', icone: 'editar', oculta: (d) => !registros.get(d.data)?.fechado, aoClicar: (d) => { const x = e.dias.find((y) => y.operacaoId === op.id && y.data === d.data); if (x) executar((est) => definirDiaFechado(est, x.id, false), 'Dia reaberto.'); } },
              { rotulo: 'Excluir', icone: 'lixo', perigo: true, oculta: (d) => !!registros.get(d.data)?.fechado, aoClicar: async (d) => { const x = e.dias.find((y) => y.operacaoId === op.id && y.data === d.data); if (x && (await confirmar({ titulo: `Excluir ${data(d.data)}?`, texto: 'Consumos voltam ao estoque e lançamentos de caixa do dia são revertidos.', perigo: true, confirmar: 'Excluir' }))) executar((est) => excluirDia(est, x.id), 'Dia excluído.'); } },
            ]}
          />
        )}
      </Secao>

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Secao titulo="Insumos consumidos" acoes={<Link to="/insumos" className="text-sm underline">Estoque</Link>}>
          {consumo.length === 0 ? <p className="cartao p-3 text-sm text-fraco">Nenhum consumo lançado nesta operação.</p> : (
            <ul className="cartao divide-y divide-borda">
              {consumo.map((c) => (
                <li key={c.insumo.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span className="min-w-0"><span className="block truncate">{c.insumo.nome}</span><span className="text-xs text-fraco">estoque atual <span className="num">{numero(c.insumo.estoqueAtual, 2)} {c.insumo.unidade}</span></span></span>
                  <span className="text-right"><span className="num block">{numero(c.quantidade, 2)} {c.insumo.unidade}</span><Valor v={c.custo} modo="neutro" className="text-xs" /></span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
        <ContasIg operacaoId={op.id} />
      </div>

      <Secao titulo="Lançamentos vinculados" acoes={<button type="button" className="text-sm underline" onClick={() => abrirLancamento({ operacaoId: op.id })}>Lançar</button>}>
        {vinculados.length === 0 ? <p className="cartao p-3 text-sm text-fraco">Nenhum lançamento etiquetado com esta operação.</p> : (
          <ul className="cartao divide-y divide-borda">{vinculados.map((t) => <li key={t.id}><LinhaTransacao t={t} contas={contas} cartoes={cartoes} categorias={categorias} /></li>)}</ul>
        )}
      </Secao>

      <div className="mt-8 border-t border-borda pt-4">
        <button type="button" className="btn-fantasma text-neg" onClick={() => void excluirOp()}><Icone nome="lixo" tamanho={18} /> Excluir operação</button>
      </div>

      {editar && <DialogoOperacao operacao={op} aoFechar={() => setEditar(false)} />}
      {dia && <DialogoDia operacaoId={op.id} dia={dia === 'novo' ? undefined : dia} aoFechar={() => setDia(null)} />}
    </Pagina>
  );
}

/** Formulário do diário com preview em tempo real (nada é persistido até salvar). */
function DialogoDia({ operacaoId, dia, aoFechar }: { operacaoId: string; dia?: DiaOperacao; aoFechar: () => void }) {
  const e = useEstado();
  const vinc = (v: 'diaReceita' | 'diaCusto') => (dia ? e.transacoes.find((t) => t.diaOperacaoId === dia.id && t.vinculo === v)?.contaId : undefined) ?? '';
  const [quando, setQuando] = useState(dia?.data ?? hojeISO());
  const [criadas, setCriadas] = useState(String(dia?.contasCriadas ?? ''));
  const [banidas, setBanidas] = useState(String(dia?.contasBanidas ?? ''));
  const [receita, setReceita] = useState(paraCampo(dia?.receita));
  const [custo, setCusto] = useState(paraCampo(dia?.custoDireto));
  const [obs, setObs] = useState(dia?.observacao ?? '');
  // Dia novo já sugere a primeira conta BRL: assim o dinheiro entra/sai do banco e o painel conta uma vez só.
  const contaPadrao = dia ? '' : (e.contas.find((c) => c.ativa && c.moeda === 'BRL')?.id ?? '');
  const [contaRec, setContaRec] = useState(dia ? vinc('diaReceita') : contaPadrao);
  const [contaCusto, setContaCusto] = useState(dia ? vinc('diaCusto') : contaPadrao);
  const [consumos, setConsumos] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    if (dia) for (const mv of e.movimentos.filter((x) => x.diaOperacaoId === dia.id && x.tipo === 'consumo')) m[mv.insumoId] = paraCampo(mv.quantidade);
    return m;
  });
  const insumos = e.insumos.filter((i) => i.escopo === 'operacional');
  const contasBRL = e.contas.filter((c) => c.ativa && c.moeda === 'BRL');

  const inteiro = (s: string) => (s.trim() === '' ? 0 : Number(s));
  const num = (s: string) => (s.trim() === '' ? 0 : lerValor(s));
  const rascunho = {
    data: quando,
    contasCriadas: inteiro(criadas),
    contasBanidas: inteiro(banidas),
    receita: num(receita),
    custoDireto: num(custo),
    consumos: Object.entries(consumos).map(([insumoId, q]) => ({ insumoId, quantidade: num(q) })),
  };
  const valido = [rascunho.contasCriadas, rascunho.contasBanidas].every((n) => Number.isInteger(n) && n >= 0) && [rascunho.receita, rascunho.custoDireto].every((n) => Number.isFinite(n) && n >= 0);
  const p = useMemo(() => (valido ? previewDiaOperacao(e, operacaoId, rascunho, dia?.id) : null), [e, operacaoId, valido, JSON.stringify(rascunho), dia?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const duplicado = e.dias.some((d) => d.operacaoId === operacaoId && d.data === quando && d.id !== dia?.id);
  const bloqueado = !valido || duplicado || !!p?.erroBanidas || Object.keys(p?.errosConsumo ?? {}).length > 0;

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (bloqueado) return;
    const ok = executar(
      (est, ctx) => salvarDia(est, { id: dia?.id, operacaoId, ...rascunho, observacao: obs, contaReceitaId: contaRec || undefined, contaCustoId: contaCusto || undefined }, ctx).estado,
      dia ? 'Dia atualizado.' : 'Dia lançado.',
    );
    if (ok) aoFechar();
  }

  return (
    <Modal aberto aoFechar={aoFechar} largura="lg" titulo={dia ? `Editar dia ${data(dia.data)}` : 'Lançar dia'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-dia" className="btn-primario" disabled={bloqueado}>Salvar dia</button></>}>
      <form id="f-dia" onSubmit={salvar} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="Data" type="date" value={quando} onChange={(ev) => setQuando(ev.target.value)} erro={duplicado ? 'Já existe lançamento nesta data. Edite o dia existente.' : null} />
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Contas criadas" type="number" inputMode="numeric" min={0} step={1} value={criadas} onChange={(ev) => setCriadas(ev.target.value)} numerico autoFocus />
          <Campo rotulo="Contas banidas" type="number" inputMode="numeric" min={0} step={1} value={banidas} onChange={(ev) => setBanidas(ev.target.value)} numerico erro={p?.erroBanidas} dica={p ? `Ativas antes deste dia: ${p.ativasAntes}` : undefined} />
          <CampoValor rotulo="Receita do dia (total)" value={receita} onChange={(ev) => setReceita(ev.target.value)} />
          <CampoValor rotulo="Custo direto do dia" value={custo} onChange={(ev) => setCusto(ev.target.value)} dica="Gastos do dia fora do estoque (ex.: mão de obra)." />
        </div>

        {insumos.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="rotulo">Consumo de estoque</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {insumos.map((i) => {
                const disp = disponivelInsumoParaDia(e, i, dia?.id);
                return (
                  <CampoValor
                    key={i.id}
                    rotulo={`${i.nome} (${i.unidade})`}
                    placeholder="0"
                    value={consumos[i.id] ?? ''}
                    onChange={(ev) => setConsumos((c) => ({ ...c, [i.id]: ev.target.value }))}
                    erro={p?.errosConsumo[i.id]}
                    dica={`Disponível ${numero(disp, 2)} · ${moeda(i.custoUnitario)}/${i.unidade}`}
                    disabled={disp <= 0}
                  />
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Selecao rotulo="Creditar receita em (opcional)" value={contaRec} onChange={(ev) => setContaRec(ev.target.value)} dica="Gera o lançamento de caixa vinculado ao dia.">
            <option value="">Não lançar no banco</option>
            {contasBRL.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
          <Selecao rotulo="Debitar custo direto de (opcional)" value={contaCusto} onChange={(ev) => setContaCusto(ev.target.value)}>
            <option value="">Não lançar no banco</option>
            {contasBRL.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        </div>
        <AreaTexto rotulo="Observação" value={obs} onChange={(ev) => setObs(ev.target.value)} rows={2} maxLength={1000} />

        <section className="rounded-raio border border-borda bg-surface2 p-3" aria-live="polite" aria-label="Prévia do dia">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-fraco">Prévia (ainda não salvo)</p>
          {p?.dia ? (
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-fraco">Contas ativas</dt><dd className="num">{p.dia.contasAtivas}</dd></div>
              <div><dt className="text-xs text-fraco">Churn do dia</dt><dd className="num">{pct(p.dia.churn)}</dd></div>
              <div><dt className="text-xs text-fraco">Custo de consumo</dt><dd><Valor v={p.custoConsumo} modo="neutro" /></dd></div>
              <div><dt className="text-xs text-fraco">Custo do dia</dt><dd><Valor v={p.dia.custoDia} modo="neutro" /></dd></div>
              <div><dt className="text-xs text-fraco">Lucro do dia</dt><dd><Valor v={p.dia.lucroDia} modo="sinal" className="font-semibold" /></dd></div>
              <div><dt className="text-xs text-fraco">Receita/conta viva</dt><dd><Valor v={p.dia.receitaPorContaViva} modo="neutro" /></dd></div>
              <div><dt className="text-xs text-fraco">Custo/conta criada</dt><dd><Valor v={p.dia.custoPorContaCriada} modo="neutro" /></dd></div>
              <div><dt className="text-xs text-fraco">Pós-reposição</dt><dd><Valor v={p.dia.receitaLiquidaPosRepos} modo="sinal" /></dd></div>
            </dl>
          ) : (
            <p className="text-sm text-fraco">Preencha números válidos para ver a prévia.</p>
          )}
        </section>
      </form>
    </Modal>
  );
}

function ContasIg({ operacaoId }: { operacaoId: string }) {
  const e = useEstado();
  const [handle, setHandle] = useState('');
  const contas = e.contasIg.filter((c) => c.operacaoId === operacaoId);
  return (
    <Secao titulo="Contas IG (opcional)">
      <div className="cartao p-3">
        <form
          className="flex gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (executar((est, ctx) => criarContaIg(est, { operacaoId, handle, criadaEm: ctx.hoje }, ctx))) setHandle('');
          }}
        >
          <Campo rotulo="Handle" className="flex-1" value={handle} onChange={(ev) => setHandle(ev.target.value)} placeholder="@conta" maxLength={60} />
          <button type="submit" className="btn-secundario self-end" disabled={!handle.trim()}>Adicionar</button>
        </form>
        {contas.length > 0 && (
          <ul className="mt-2 divide-y divide-borda text-sm">
            {contas.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
                <span className="min-w-0 truncate">@{c.handle} <Selo>{c.status === 'ativa' ? 'Ativa' : c.status === 'banida' ? `Banida ${c.banidaEm ? data(c.banidaEm) : ''}` : 'Pausada'}</Selo></span>
                <span className="flex items-center">
                  <select className="campo w-auto" aria-label={`Status de @${c.handle}`} value={c.status} onChange={(ev) => executar((est, ctx) => mudarStatusContaIg(est, c.id, ev.target.value as 'ativa' | 'banida' | 'pausada', ctx))}>
                    <option value="ativa">Ativa</option>
                    <option value="banida">Banida</option>
                    <option value="pausada">Pausada</option>
                  </select>
                  <button type="button" className="btn-fantasma px-2 text-neg" aria-label={`Remover @${c.handle}`} onClick={() => executar((est) => excluirContaIg(est, c.id))}><Icone nome="lixo" tamanho={16} /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-fraco">Detalhe opcional. As métricas usam os totais do diário.</p>
      </div>
    </Secao>
  );
}
