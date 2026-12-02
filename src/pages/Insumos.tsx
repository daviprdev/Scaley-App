import { useState, type FormEvent } from 'react';
import type { Escopo, Insumo, OrigemTransacao } from '@/types/domain';
import { ajustarEstoque, comprarInsumo, criarInsumo, editarInsumo, excluirInsumo, excluirMovimentoAjuste } from '@/domain/insumos';
import { valorEmEstoque } from '@/lib/calc/estoque';
import { data, lerValor, moeda, numero, paraCampo } from '@/lib/format';
import { executar, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { disponivelParaLancamento } from '@/store/visoes';
import { Pagina } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, Opcoes, Selecao } from '@/components/ui/Campo';
import { Lista } from '@/components/ui/Lista';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';

type Dlg = { t: 'insumo'; i?: Insumo } | { t: 'compra'; i: Insumo } | { t: 'ajuste'; i: Insumo } | { t: 'historico'; i: Insumo } | null;

export default function Insumos() {
  const e = useEstado();
  const [dlg, setDlg] = useState<Dlg>(null);
  return (
    <Pagina titulo="Insumos" subtitulo="Comprados em lote, consumidos no diário. Custo unitário = média ponderada das compras." acoes={<button type="button" className="btn-primario" onClick={() => setDlg({ t: 'insumo' })}><Icone nome="adicionar" tamanho={18} /> Novo</button>}>
      {e.insumos.length === 0 ? (
        <Vazio icone="insumo" titulo="Nenhum insumo" acao={<button type="button" className="btn-primario" onClick={() => setDlg({ t: 'insumo' })}>Cadastrar</button>} />
      ) : (
        <Lista
          rotulo="Insumos"
          itens={e.insumos}
          chave={(i) => i.id}
          ordemInicial={{ chave: 'nome' }}
          colunas={[
            { chave: 'nome', titulo: 'Insumo', render: (i) => i.nome, ordenar: (i) => i.nome },
            { chave: 'estoque', titulo: 'Estoque', render: (i) => <span className="num">{numero(i.estoqueAtual, 2)} {i.unidade}</span>, ordenar: (i) => i.estoqueAtual, direita: true, classe: 'w-[150px]' },
            { chave: 'custo', titulo: 'Custo unit.', render: (i) => <span className="num">{moeda(i.custoUnitario)}</span>, ordenar: (i) => i.custoUnitario, direita: true, classe: 'w-[130px]' },
            { chave: 'valor', titulo: 'Valor em estoque', render: (i) => <Valor v={valorEmEstoque(i.estoqueAtual, i.custoUnitario)} modo="neutro" />, ordenar: (i) => valorEmEstoque(i.estoqueAtual, i.custoUnitario), direita: true, classe: 'w-[160px]' },
          ]}
          cartao={(i) => (
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0"><span className="block truncate font-medium">{i.nome}</span><span className="text-xs text-fraco"><span className="num">{moeda(i.custoUnitario)}</span>/{i.unidade}</span></span>
              <span className="text-right"><span className="num block font-semibold">{numero(i.estoqueAtual, 2)} {i.unidade}</span><Valor v={valorEmEstoque(i.estoqueAtual, i.custoUnitario)} modo="neutro" className="text-xs text-fraco" /></span>
            </div>
          )}
          acoes={[
            { rotulo: 'Comprar', icone: 'adicionar', aoClicar: (i) => setDlg({ t: 'compra', i }) },
            { rotulo: 'Ajustar', icone: 'ajuste', aoClicar: (i) => setDlg({ t: 'ajuste', i }) },
            { rotulo: 'Histórico', icone: 'lista', aoClicar: (i) => setDlg({ t: 'historico', i }) },
            { rotulo: 'Editar', icone: 'editar', aoClicar: (i) => setDlg({ t: 'insumo', i }) },
            { rotulo: 'Excluir', icone: 'lixo', perigo: true, oculta: (i) => e.movimentos.some((m) => m.insumoId === i.id), aoClicar: async (i) => { if (await confirmar({ titulo: `Excluir ${i.nome}?`, texto: 'Insumo sem movimentos.', perigo: true, confirmar: 'Excluir' })) executar((est) => excluirInsumo(est, i.id), 'Insumo excluído.'); } },
          ]}
        />
      )}
      {dlg?.t === 'insumo' && <DialogoInsumo insumo={dlg.i} aoFechar={() => setDlg(null)} />}
      {dlg?.t === 'compra' && <DialogoCompra insumo={dlg.i} aoFechar={() => setDlg(null)} />}
      {dlg?.t === 'ajuste' && <DialogoAjusteEstoque insumo={dlg.i} aoFechar={() => setDlg(null)} />}
      {dlg?.t === 'historico' && <DialogoHistorico insumo={dlg.i} aoFechar={() => setDlg(null)} />}
    </Pagina>
  );
}

function DialogoInsumo({ insumo, aoFechar }: { insumo?: Insumo; aoFechar: () => void }) {
  const e = useEstado();
  const temCompra = !!insumo && e.movimentos.some((m) => m.insumoId === insumo.id && m.tipo === 'compra');
  const [nome, setNome] = useState(insumo?.nome ?? '');
  const [unidade, setUnidade] = useState(insumo?.unidade ?? 'unidade');
  const [escopo, setEscopo] = useState<Escopo>(insumo?.escopo ?? 'operacional');
  const [custo, setCusto] = useState(paraCampo(insumo?.custoUnitario ?? 0));
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const d = { nome, unidade, escopo, custoUnitario: lerValor(custo || '0') };
    if (executar((est, ctx) => (insumo ? editarInsumo(est, { ...d, id: insumo.id }) : criarInsumo(est, d, ctx)), 'Insumo salvo.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={insumo ? `Editar ${insumo.nome}` : 'Novo insumo'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-ins" className="btn-primario">Salvar</button></>}>
      <form id="f-ins" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus required maxLength={60} />
        <Campo rotulo="Unidade" value={unidade} onChange={(ev) => setUnidade(ev.target.value)} required maxLength={20} dica="Ex.: GB, unidade, chip" />
        <Opcoes rotulo="Escopo" valor={escopo} aoMudar={setEscopo} opcoes={[{ valor: 'operacional', rotulo: 'Operacional' }, { valor: 'pessoal', rotulo: 'Pessoal' }]} />
        <CampoValor rotulo="Custo unitário inicial" value={custo} onChange={(ev) => setCusto(ev.target.value)} disabled={temCompra} dica={temCompra ? 'Com compras registradas, o custo é a média ponderada delas.' : 'Usado até a primeira compra.'} />
      </form>
    </Modal>
  );
}

function DialogoCompra({ insumo, aoFechar }: { insumo: Insumo; aoFechar: () => void }) {
  const e = useEstado();
  const origens = [
    ...e.contas.filter((c) => c.ativa).map((c) => ({ chave: `banco:${c.id}`, rotulo: `🏦 ${c.nome} (${c.moeda})` })),
    ...e.cartoes.filter((c) => c.ativo).map((c) => ({ chave: `cartao:${c.id}`, rotulo: `💳 ${c.nome}` })),
  ];
  const [qtd, setQtd] = useState('');
  const [total, setTotal] = useState('');
  const [origem, setOrigem] = useState(origens[0]?.chave ?? '');
  const [quando, setQuando] = useState(hojeISO());
  const [tipo, id] = origem.split(':') as [OrigemTransacao, string];
  const disponivel = tipo === 'cartao' ? disponivelParaLancamento(e, id) : null;

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const d = { insumoId: insumo.id, quantidade: lerValor(qtd), valorTotal: lerValor(total), data: quando, origem: tipo, contaId: tipo === 'banco' ? id : undefined, cartaoId: tipo === 'cartao' ? id : undefined };
    if (executar((est, ctx) => comprarInsumo(est, d, ctx), 'Compra lançada: despesa + entrada de estoque.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Comprar ${insumo.nome}`} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-comp" className="btn-primario" disabled={!origens.length}>Lançar compra</button></>}>
      {!origens.length ? <p className="text-sm">Cadastre um banco ou cartão antes.</p> : (
        <form id="f-comp" onSubmit={salvar} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <CampoValor rotulo={`Quantidade (${insumo.unidade})`} value={qtd} onChange={(ev) => setQtd(ev.target.value)} autoFocus placeholder="0" />
            <CampoValor rotulo="Valor total" value={total} onChange={(ev) => setTotal(ev.target.value)} />
          </div>
          <Selecao rotulo="Pagar com" value={origem} onChange={(ev) => setOrigem(ev.target.value)} dica={disponivel !== null ? `Disponível no cartão: ${moeda(disponivel)}` : undefined}>
            {origens.map((o) => <option key={o.chave} value={o.chave}>{o.rotulo}</option>)}
          </Selecao>
          <Campo rotulo="Data" type="date" value={quando} onChange={(ev) => setQuando(ev.target.value)} />
          <p className="text-xs text-fraco">Gera, juntos: uma despesa {insumo.escopo} na origem escolhida e a entrada no estoque. Excluir a despesa reverte os dois.</p>
        </form>
      )}
    </Modal>
  );
}

function DialogoAjusteEstoque({ insumo, aoFechar }: { insumo: Insumo; aoFechar: () => void }) {
  const [delta, setDelta] = useState('');
  const [motivo, setMotivo] = useState('');
  const [quando, setQuando] = useState(hojeISO());
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (executar((est, ctx) => ajustarEstoque(est, { insumoId: insumo.id, delta: lerValor(delta), motivo, data: quando }, ctx), 'Estoque ajustado.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Ajustar estoque · ${insumo.nome}`} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-aje" className="btn-primario">Ajustar</button></>}>
      <form id="f-aje" onSubmit={salvar} className="flex flex-col gap-4">
        <p className="text-sm text-fraco">Atual: <span className="num">{numero(insumo.estoqueAtual, 2)} {insumo.unidade}</span>. Use negativo para perda, positivo para sobra. O estoque não pode ficar negativo.</p>
        <CampoValor rotulo={`Diferença (${insumo.unidade})`} value={delta} onChange={(ev) => setDelta(ev.target.value)} autoFocus placeholder="-1" />
        <Campo rotulo="Motivo (obrigatório)" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} required minLength={3} maxLength={200} />
        <Campo rotulo="Data" type="date" value={quando} onChange={(ev) => setQuando(ev.target.value)} />
      </form>
    </Modal>
  );
}

const ROTULO_MOV = { compra: 'Compra', consumo: 'Consumo', ajuste: 'Ajuste' } as const;

function DialogoHistorico({ insumo, aoFechar }: { insumo: Insumo; aoFechar: () => void }) {
  const e = useEstado();
  const movs = e.movimentos.filter((m) => m.insumoId === insumo.id).sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Movimentos · ${insumo.nome}`} largura="lg">
      {movs.length === 0 ? <p className="text-sm text-fraco">Sem movimentos.</p> : (
        <ul className="divide-y divide-borda">
          {movs.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0">
                <span className="num text-fraco">{data(m.data)}</span> · {ROTULO_MOV[m.tipo]}
                {m.motivo && <span className="block truncate text-xs text-fraco">{m.motivo}</span>}
                {m.diaOperacaoId && <span className="block text-xs text-fraco">diário da operação</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className="num text-right">{m.tipo === 'consumo' ? '−' : m.quantidade > 0 ? '+' : ''}{numero(m.tipo === 'consumo' ? m.quantidade : m.quantidade, 2)} {insumo.unidade}<span className="block text-xs text-fraco">@ {moeda(m.custoUnitario)}</span></span>
                {m.tipo === 'ajuste' && (
                  <button type="button" className="btn-fantasma px-2 text-neg" aria-label="Excluir ajuste" onClick={() => executar((est) => excluirMovimentoAjuste(est, m.id), 'Ajuste removido.')}>
                    <Icone nome="lixo" tamanho={16} />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
