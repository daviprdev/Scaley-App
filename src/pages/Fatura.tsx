import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { excluirTransacao, fecharFatura, pagarFatura } from '@/domain/financeiro';
import { valorEmAberto } from '@/lib/calc/cartao';
import { data, lerValor, mesAno, paraCampo } from '@/lib/format';
import { executar, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { mapaPorId } from '@/store/visoes';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, Selecao } from '@/components/ui/Campo';
import { Valor } from '@/components/ui/Valor';
import { Selo } from '@/components/ui/Selo';
import { Vazio } from '@/components/ui/Vazio';
import { Lista } from '@/components/ui/Lista';
import { confirmar } from '@/components/ui/confirmacao';
import { LinhaTransacao } from '@/components/LinhaTransacao';
import { ROTULO_FATURA } from '@/lib/rotulos';

export default function FaturaPagina() {
  const { id } = useParams();
  const e = useEstado();
  const f = e.faturas.find((x) => x.id === id);
  const [pagar, setPagar] = useState(false);
  if (!f) return <Pagina titulo="Fatura"><Vazio titulo="Fatura não encontrada" acao={<Link to="/cartoes" className="btn-primario">Voltar</Link>} /></Pagina>;
  const cartao = e.cartoes.find((c) => c.id === f.cartaoId);
  const compras = e.transacoes.filter((t) => t.faturaId === f.id && t.tipo === 'despesa').sort((a, b) => b.data.localeCompare(a.data));
  const pagamentos = e.transacoes.filter((t) => t.faturaId === f.id && t.vinculo === 'pagamentoFatura');
  const aberto = valorEmAberto(f);
  const contas = mapaPorId(e.contas);
  const cartoes = mapaPorId(e.cartoes);
  const categorias = mapaPorId(e.categorias);

  return (
    <Pagina
      titulo={`Fatura ${cartao?.nome ?? ''} · ${mesAno(f.ciclo)}`}
      subtitulo={<Link to="/cartoes" className="underline">← Cartões</Link>}
      acoes={
        <>
          {f.status === 'aberta' && (
            <button type="button" className="btn-secundario" onClick={async () => { if (await confirmar({ titulo: 'Fechar fatura?', texto: 'Compras novas deste ciclo irão para a próxima fatura.' })) executar((est) => fecharFatura(est, f.id), 'Fatura fechada.'); }}>
              Fechar fatura
            </button>
          )}
          {(f.status === 'fechada' || f.status === 'parcial') && aberto > 0 && <button type="button" className="btn-primario" onClick={() => setPagar(true)}>Pagar</button>}
        </>
      }
    >
      <dl className="cartao grid grid-cols-2 gap-3 p-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <div><dt className="text-xs text-fraco">Status</dt><dd><Selo tom={f.status === 'aberta' ? 'escopo' : 'neutro'}>{ROTULO_FATURA[f.status]}</Selo></dd></div>
        <div><dt className="text-xs text-fraco">Total</dt><dd><Valor v={f.total} modo="neutro" className="font-semibold" /></dd></div>
        <div><dt className="text-xs text-fraco">Pago</dt><dd><Valor v={f.valorPago} modo="neutro" /></dd></div>
        <div><dt className="text-xs text-fraco">Em aberto</dt><dd><Valor v={aberto} modo="neutro" /></dd></div>
        <div><dt className="text-xs text-fraco">Fechamento</dt><dd className="num">{data(f.dataFechamento)}</dd></div>
        <div><dt className="text-xs text-fraco">Vencimento</dt><dd className="num">{data(f.dataVencimento)}</dd></div>
      </dl>

      <Secao titulo={`Compras (${compras.length})`}>
        {compras.length === 0 ? (
          <p className="cartao p-3 text-sm text-fraco">Nenhuma compra nesta fatura.</p>
        ) : (
          <Lista
            rotulo="Compras da fatura"
            itens={compras}
            chave={(t) => t.id}
            ordemInicial={{ chave: 'data', desc: true }}
            colunas={[
              { chave: 'data', titulo: 'Data', render: (t) => <span className="num">{data(t.data)}</span>, ordenar: (t) => t.data, classe: 'w-[120px]' },
              { chave: 'desc', titulo: 'Descrição', render: (t) => t.descricao || categorias.get(t.categoriaId ?? '')?.nome || 'Compra', ordenar: (t) => t.descricao },
              { chave: 'valor', titulo: 'Valor', render: (t) => <Valor v={t.valor} modo="neutro" />, ordenar: (t) => t.valor, direita: true, classe: 'w-[150px]' },
            ]}
            cartao={(t) => <LinhaTransacao t={t} contas={contas} cartoes={cartoes} categorias={categorias} compacta={false} />}
            acoes={
              f.status === 'paga'
                ? []
                : [{
                    rotulo: 'Estornar',
                    icone: 'lixo',
                    perigo: true,
                    aoClicar: async (t) => {
                      if (await confirmar({ titulo: 'Estornar compra?', texto: 'O valor sai da fatura e o limite volta.', confirmar: 'Estornar', perigo: true })) executar((est) => excluirTransacao(est, t.id), 'Compra estornada.');
                    },
                  }]
            }
          />
        )}
      </Secao>

      {pagamentos.length > 0 && (
        <Secao titulo="Pagamentos">
          <ul className="cartao divide-y divide-borda">
            {pagamentos.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                <span><span className="num">{data(t.data)}</span> · {contas.get(t.contaId ?? '')?.nome}</span>
                <span className="flex items-center gap-1">
                  <Valor v={t.valor} modo="neutro" />
                  <button type="button" className="btn-fantasma px-2 text-neg" aria-label="Desfazer pagamento" onClick={async () => { if (await confirmar({ titulo: 'Desfazer pagamento?', texto: 'O valor volta para o banco e a fatura reabre o saldo.', perigo: true, confirmar: 'Desfazer' })) executar((est) => excluirTransacao(est, t.id), 'Pagamento desfeito.'); }}>
                    Desfazer
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      {pagar && <DialogoPagar faturaId={f.id} aberto={aberto} bancoPadrao={f.bancoDebitoId ?? cartao?.bancoPagadorId} aoFechar={() => setPagar(false)} />}
    </Pagina>
  );
}

function DialogoPagar({ faturaId, aberto, bancoPadrao, aoFechar }: { faturaId: string; aberto: number; bancoPadrao?: string; aoFechar: () => void }) {
  const e = useEstado();
  const bancos = e.contas.filter((c) => c.ativa && c.moeda === 'BRL');
  const [conta, setConta] = useState(bancoPadrao && bancos.some((b) => b.id === bancoPadrao) ? bancoPadrao : (bancos[0]?.id ?? ''));
  const [valor, setValor] = useState(paraCampo(aberto));
  const [quando, setQuando] = useState(hojeISO());
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (executar((est, ctx) => pagarFatura(est, { faturaId, contaId: conta, valor: lerValor(valor), data: quando }, ctx), 'Pagamento registrado.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Pagar fatura" rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-pag" className="btn-primario">Pagar</button></>}>
      <form id="f-pag" onSubmit={salvar} className="flex flex-col gap-4">
        <Selecao rotulo="Debitar de" value={conta} onChange={(ev) => setConta(ev.target.value)}>
          {bancos.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
        </Selecao>
        <CampoValor rotulo="Valor" value={valor} onChange={(ev) => setValor(ev.target.value)} dica="Menor que o total = pagamento parcial." autoFocus />
        <Campo rotulo="Data" type="date" value={quando} onChange={(ev) => setQuando(ev.target.value)} />
      </form>
    </Modal>
  );
}
