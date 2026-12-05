import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ContaBancaria, Moeda, TipoConta } from '@/types/domain';
import { ajustarSaldo, criarConta, definirContaAtiva, editarConta, moverConta, transferir } from '@/domain/financeiro';
import { equivalenciaEstimada, saldoConsolidado } from '@/lib/calc/contas';
import { data, lerValor, moeda, numero, paraCampo } from '@/lib/format';
import { F } from '@/lib/formulas';
import { ROTULO_TIPO } from '@/lib/rotulos';
import { executar, useEscopo, useEstado } from '@/store/app';
import { abrirLancamento } from '@/store/lancamento';
import { mapaPorId, transacoesDaConta, valorNaConta, visaoBancoComFaturas } from '@/store/visoes';
import { MenuAcoes } from '@/components/ui/MenuAcoes';
import { hojeISO } from '@/store/ctx';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, Selecao } from '@/components/ui/Campo';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Explicacao } from '@/components/ui/Metrica';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';

const TIPOS: Record<TipoConta, string> = { corrente: 'Corrente', digital: 'Digital', poupanca: 'Poupança', carteiraCripto: 'Carteira cripto' };
const CORES = ['#8B93A1', '#7C8DB5', '#8AA39B', '#A59482', '#9B8BB0', '#A08A8A'];

type Dialogo = { tipo: 'conta'; conta?: ContaBancaria } | { tipo: 'ajuste'; conta: ContaBancaria } | { tipo: 'transferir'; origem?: ContaBancaria } | { tipo: 'historico'; conta: ContaBancaria } | null;

export default function Bancos() {
  const e = useEstado();
  const [dlg, setDlg] = useState<Dialogo>(null);
  const [verArquivadas, setVerArquivadas] = useState(false);
  const ativas = e.contas.filter((c) => c.ativa);
  const arquivadas = e.contas.filter((c) => !c.ativa);

  async function arquivar(c: ContaBancaria) {
    if (Math.abs(c.saldoAtual) >= 0.01) {
      const ok = await confirmar({
        titulo: 'Arquivar conta com saldo?',
        texto: `${c.nome} ainda tem ${moeda(c.saldoAtual, c.moeda)}. Arquivada, ela sai dos saldos consolidados. Continuar?`,
        confirmar: 'Arquivar',
        perigo: true,
      });
      if (!ok) return;
    }
    executar((est) => definirContaAtiva(est, c.id, false), `${c.nome} arquivada.`);
  }

  const secao = (m: Moeda) => {
    const lista = [...ativas].filter((c) => c.moeda === m).sort((a, b) => a.ordem - b.ordem);
    if (!lista.length) return null;
    const total = saldoConsolidado(e.contas, m);
    const equiv = m === 'USDT' ? equivalenciaEstimada(total, e.config.cotacaoUsdt) : null;
    return (
      <Secao
        titulo={m === 'BRL' ? 'Contas em reais (BRL)' : 'Contas em USDT'}
        acoes={
          <span className="flex items-center gap-1 text-sm">
            Total <Valor v={total} m={m} className="font-semibold" />
            <Explicacao titulo={`Total ${m}`} formula={m === 'BRL' ? F.saldoBRL : F.saldoUSDT} periodo="agora" />
          </span>
        }
      >
        {m === 'USDT' && (
          <p className="mb-2 text-xs text-fraco">
            Cotação manual: <span className="num">{e.config.cotacaoUsdt > 0 ? numero(e.config.cotacaoUsdt, 2) : 'não definida'}</span>
            {equiv !== null && <> · total ≈ <span className="num">{moeda(equiv)}</span> (estimativa)</>}
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {lista.map((c, i) => (
            <CartaoBanco
              key={c.id}
              c={c}
              primeiro={i === 0}
              ultimo={i === lista.length - 1}
              aoAcao={(a) => (a === 'arquivar' ? void arquivar(c) : a === 'subir' || a === 'descer' ? executar((est) => moverConta(est, c.id, a === 'subir' ? -1 : 1)) : setDlg(a === 'transferir' ? { tipo: 'transferir', origem: c } : { tipo: a, conta: c }))}
            />
          ))}
        </ul>
      </Secao>
    );
  };

  return (
    <Pagina
      titulo="Bancos"
      subtitulo="Saldos por conta, separados por moeda."
      acoes={
        <>
          {ativas.length > 1 && (
            <button type="button" className="btn-secundario" onClick={() => setDlg({ tipo: 'transferir' })}>
              <Icone nome="transferir" tamanho={18} /> Transferir
            </button>
          )}
          <Link to="/importar" className="btn-secundario"><Icone nome="backup" tamanho={18} /> Importar extrato</Link>
          <button type="button" className="btn-primario" onClick={() => setDlg({ tipo: 'conta' })}>
            <Icone nome="adicionar" tamanho={18} /> Nova conta
          </button>
        </>
      }
    >
      {ativas.length === 0 ? (
        <Vazio icone="banco" titulo="Nenhuma conta cadastrada" acao={<button type="button" className="btn-primario" onClick={() => setDlg({ tipo: 'conta' })}>Cadastrar primeira conta</button>}>
          Cadastre cada banco e carteira com o saldo de hoje. Contas USDT ficam sempre separadas das contas em reais.
        </Vazio>
      ) : (
        <>
          {secao('BRL')}
          {secao('USDT')}
        </>
      )}

      {arquivadas.length > 0 && (
        <Secao titulo="Arquivadas" acoes={<button type="button" className="text-sm underline" aria-expanded={verArquivadas} onClick={() => setVerArquivadas((x) => !x)}>{verArquivadas ? 'Esconder' : `Mostrar (${arquivadas.length})`}</button>}>
          {verArquivadas && (
            <ul className="cartao divide-y divide-borda">
              {arquivadas.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span className="min-w-0 truncate">{c.nome} <span className="text-fraco">({c.moeda})</span></span>
                  <span className="flex items-center gap-2">
                    <Valor v={c.saldoAtual} m={c.moeda} />
                    <button type="button" className="btn-secundario" onClick={() => executar((est) => definirContaAtiva(est, c.id, true), `${c.nome} reativada.`)}>Reativar</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      )}

      {dlg?.tipo === 'conta' && <DialogoConta conta={dlg.conta} aoFechar={() => setDlg(null)} />}
      {dlg?.tipo === 'ajuste' && <DialogoAjuste conta={dlg.conta} aoFechar={() => setDlg(null)} />}
      {dlg?.tipo === 'transferir' && <DialogoTransferir origem={dlg.origem} aoFechar={() => setDlg(null)} />}
      {dlg?.tipo === 'historico' && <DialogoHistorico conta={dlg.conta} aoFechar={() => setDlg(null)} />}
    </Pagina>
  );
}

function DialogoConta({ conta, aoFechar }: { conta?: ContaBancaria; aoFechar: () => void }) {
  const [nome, setNome] = useState(conta?.nome ?? '');
  const [tipo, setTipo] = useState<TipoConta>(conta?.tipo ?? 'digital');
  const [moedaC, setMoeda] = useState<Moeda>(conta?.moeda ?? 'BRL');
  const [saldo, setSaldo] = useState(paraCampo(conta?.saldoInicial ?? 0));
  const [cor, setCor] = useState(conta?.cor ?? CORES[0]!);

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const s = lerValor(saldo || '0');
    const dados = { nome, tipo, moeda: moedaC, saldoInicial: s, cor };
    const ok = executar((est, ctx) => (conta ? editarConta(est, { ...dados, id: conta.id }) : criarConta(est, dados, ctx)), conta ? 'Conta atualizada.' : 'Conta criada.');
    if (ok) aoFechar();
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={conta ? `Editar ${conta.nome}` : 'Nova conta'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-conta" className="btn-primario">Salvar</button></>}>
      <form id="f-conta" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} required autoFocus maxLength={80} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Selecao rotulo="Tipo" value={tipo} onChange={(ev) => { const t = ev.target.value as TipoConta; setTipo(t); if (t === 'carteiraCripto' && !conta) setMoeda('USDT'); }}>
            {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selecao>
          <Selecao rotulo="Moeda" value={moedaC} onChange={(ev) => setMoeda(ev.target.value as Moeda)} dica={conta ? 'Não muda se já houver lançamentos.' : undefined}>
            <option value="BRL">BRL (reais)</option>
            <option value="USDT">USDT</option>
          </Selecao>
        </div>
        <CampoValor rotulo={`Saldo inicial (${moedaC})`} value={saldo} onChange={(ev) => setSaldo(ev.target.value)} dica={conta ? 'Alterar o saldo inicial recalcula o saldo atual. Para corrigir o saldo de hoje, use Ajustar.' : 'Saldo de hoje nesta conta.'} />
        <fieldset>
          <legend className="rotulo">Cor</legend>
          <div className="flex flex-wrap gap-2">
            {CORES.map((c) => (
              <button key={c} type="button" className="h-11 w-11 rounded-full border-2" style={{ background: c, borderColor: cor === c ? 'var(--texto)' : 'transparent' }} aria-pressed={cor === c} aria-label={`Cor ${c}`} onClick={() => setCor(c)} />
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function DialogoAjuste({ conta, aoFechar }: { conta: ContaBancaria; aoFechar: () => void }) {
  const escopo = useEscopo();
  const [novo, setNovo] = useState(paraCampo(conta.saldoAtual));
  const [motivo, setMotivo] = useState('');
  const [quando, setQuando] = useState(hojeISO());
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const ok = executar((est, ctx) => ajustarSaldo(est, { contaId: conta.id, novoSaldo: lerValor(novo), motivo, data: quando, escopo }, ctx), 'Saldo ajustado.');
    if (ok) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Ajustar saldo · ${conta.nome}`} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-aj" className="btn-primario">Ajustar</button></>}>
      <form id="f-aj" onSubmit={salvar} className="flex flex-col gap-4">
        <p className="text-sm text-fraco">Saldo atual: <Valor v={conta.saldoAtual} m={conta.moeda} />. O ajuste não conta como receita nem despesa; fica registrado no histórico com o motivo.</p>
        <CampoValor rotulo={`Saldo correto (${conta.moeda})`} value={novo} onChange={(ev) => setNovo(ev.target.value)} autoFocus />
        <Campo rotulo="Motivo (obrigatório)" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} required minLength={3} maxLength={200} />
        <Campo rotulo="Data" type="date" value={quando} onChange={(ev) => setQuando(ev.target.value)} />
      </form>
    </Modal>
  );
}

function DialogoTransferir({ origem, aoFechar }: { origem?: ContaBancaria; aoFechar: () => void }) {
  const e = useEstado();
  const escopo = useEscopo();
  const ativas = e.contas.filter((c) => c.ativa);
  const [de, setDe] = useState(origem?.id ?? ativas[0]?.id ?? '');
  const moedaDe = e.contas.find((c) => c.id === de)?.moeda;
  const destinos = ativas.filter((c) => c.id !== de && c.moeda === moedaDe);
  const [para, setPara] = useState(destinos[0]?.id ?? '');
  const [valor, setValor] = useState('');
  const [quando, setQuando] = useState(hojeISO());
  const [descricao, setDescricao] = useState('');
  const paraValido = destinos.some((c) => c.id === para) ? para : (destinos[0]?.id ?? '');

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const ok = executar((est, ctx) => transferir(est, { origemId: de, destinoId: paraValido, valor: lerValor(valor), data: quando, descricao, escopo }, ctx), 'Transferência registrada.');
    if (ok) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Transferir entre contas" rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-tr" className="btn-primario" disabled={!paraValido}>Transferir</button></>}>
      <form id="f-tr" onSubmit={salvar} className="flex flex-col gap-4">
        <Selecao rotulo="De" value={de} onChange={(ev) => setDe(ev.target.value)}>
          {ativas.map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.moeda})</option>)}
        </Selecao>
        <Selecao rotulo="Para" value={paraValido} onChange={(ev) => setPara(ev.target.value)} dica="Só contas da mesma moeda: BRL ↔ USDT não é permitido." disabled={!destinos.length}>
          {destinos.length === 0 && <option value="">Nenhuma conta {moedaDe} disponível</option>}
          {destinos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Selecao>
        <CampoValor rotulo={`Valor (${moedaDe ?? ''})`} value={valor} onChange={(ev) => setValor(ev.target.value)} autoFocus />
        <Campo rotulo="Data" type="date" value={quando} onChange={(ev) => setQuando(ev.target.value)} />
        <Campo rotulo="Descrição (opcional)" value={descricao} onChange={(ev) => setDescricao(ev.target.value)} maxLength={200} />
      </form>
    </Modal>
  );
}

function DialogoHistorico({ conta, aoFechar }: { conta: ContaBancaria; aoFechar: () => void }) {
  const e = useEstado();
  const ajustes = e.transacoes.filter((t) => t.tipo === 'ajuste' && t.contaId === conta.id).sort((a, b) => b.data.localeCompare(a.data));
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Ajustes · ${conta.nome}`}>
      {ajustes.length === 0 ? (
        <p className="text-sm text-fraco">Nenhum ajuste registrado.</p>
      ) : (
        <ul className="divide-y divide-borda">
          {ajustes.map((t) => (
            <li key={t.id} className="flex items-start justify-between gap-2 py-2 text-sm">
              <span className="min-w-0"><span className="num text-fraco">{data(t.data)}</span><span className="block break-words">{t.descricao}</span></span>
              <Valor v={t.valor} m={t.moeda} modo="sinal" />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

type AcaoBanco = 'conta' | 'ajuste' | 'transferir' | 'historico' | 'arquivar' | 'subir' | 'descer';

/** Card de banco: toque no topo abre/fecha a lista de lançamentos da conta. */
function CartaoBanco({ c, primeiro, ultimo, aoAcao }: { c: ContaBancaria; primeiro: boolean; ultimo: boolean; aoAcao: (a: AcaoBanco) => void }) {
  const e = useEstado();
  const [aberto, setAberto] = useState(false);
  const [limite, setLimite] = useState(15);
  const fat = visaoBancoComFaturas(e, c.id);
  const equiv = c.moeda === 'USDT' ? equivalenciaEstimada(c.saldoAtual, e.config.cotacaoUsdt) : null;
  const ts = aberto ? transacoesDaConta(e, c.id) : [];
  const categorias = mapaPorId(e.categorias);
  const idLista = `lanc-${c.id}`;
  return (
    <li className="cartao min-w-0">
      <button type="button" className="flex w-full min-w-0 items-center justify-between gap-3 p-4 text-left hover:bg-surface2" aria-expanded={aberto} aria-controls={idLista} onClick={() => setAberto((x) => !x)}>
        <span className="flex min-w-0 items-center gap-3">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.cor }} aria-hidden />
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold">{c.nome}</span>
            <span className="text-xs text-fraco">{TIPOS[c.tipo]} · {aberto ? 'ocultar lançamentos' : 'ver lançamentos'}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right">
            <Valor v={c.saldoAtual} m={c.moeda} className="text-lg font-semibold" />
            {equiv !== null && <span className="block text-xs text-fraco">≈ <span className="num">{moeda(equiv)}</span> est.</span>}
          </span>
          <Icone nome={aberto ? 'setaCima' : 'setaBaixo'} tamanho={16} className="text-fraco" />
        </span>
      </button>
      {fat.emAberto > 0 && (
        <p className="border-t border-borda px-4 py-2 text-sm">
          Faturas de cartão a pagar: <Valor v={fat.emAberto} modo="neutro" /> · sobra após pagar: <Valor v={fat.sobra} className="font-semibold" />
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-borda px-4 py-3">
        <button type="button" className="btn-secundario" onClick={() => abrirLancamento({ tipo: 'despesa', origem: { tipo: 'banco', id: c.id } })}>− Gasto</button>
        <button type="button" className="btn-secundario" onClick={() => abrirLancamento({ tipo: 'receita', origem: { tipo: 'banco', id: c.id } })}>+ Ganho</button>
        <button type="button" className="btn-fantasma" onClick={() => aoAcao('conta')}><Icone nome="editar" tamanho={16} /> Editar</button>
        <button type="button" className="btn-fantasma" onClick={() => aoAcao('ajuste')}><Icone nome="ajuste" tamanho={16} /> Ajustar saldo</button>
        <MenuAcoes
          rotulo={`Mais ações de ${c.nome}`}
          itens={[
            { rotulo: 'Transferir', icone: 'transferir', aoClicar: () => aoAcao('transferir') },
            { rotulo: 'Histórico de ajustes', icone: 'lista', aoClicar: () => aoAcao('historico') },
            ...(primeiro ? [] : [{ rotulo: 'Mover para cima', icone: 'setaCima' as const, aoClicar: () => aoAcao('subir') }]),
            ...(ultimo ? [] : [{ rotulo: 'Mover para baixo', icone: 'setaBaixo' as const, aoClicar: () => aoAcao('descer') }]),
            { rotulo: 'Arquivar', icone: 'arquivo', perigo: true, aoClicar: () => aoAcao('arquivar') },
          ]}
        />
      </div>
      {aberto && (
        <div id={idLista} className="border-t border-borda">
          {ts.length === 0 ? (
            <p className="p-4 text-sm text-fraco">Nenhum lançamento nesta conta ainda.</p>
          ) : (
            <>
              <ul className="divide-y divide-borda">
                {ts.slice(0, limite).map((t) => {
                  const cat = t.categoriaId ? categorias.get(t.categoriaId) : undefined;
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{t.descricao || cat?.nome || ROTULO_TIPO[t.tipo]}</span>
                        <span className="block truncate text-xs text-fraco"><span className="num">{data(t.data)}</span>{cat ? ` · ${cat.icone} ${cat.nome}` : ''}{t.tipo === 'transferencia' ? ' · transferência' : t.tipo === 'ajuste' ? ' · ajuste' : ''}</span>
                      </span>
                      <Valor v={valorNaConta(t, c.id)} m={c.moeda} modo="sinal" />
                    </li>
                  );
                })}
              </ul>
              {ts.length > limite && (
                <button type="button" className="btn-fantasma w-full" onClick={() => setLimite((l) => l + 30)}>Ver mais ({ts.length - limite})</button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}
