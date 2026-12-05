import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Cartao } from '@/types/domain';
import { ROTULO_FATURA } from '@/lib/rotulos';
import { criarCartao, definirCartaoAtivo, editarCartao } from '@/domain/financeiro';
import { valorEmAberto } from '@/lib/calc/cartao';
import { data, lerValor, mesAno, moeda, paraCampo } from '@/lib/format';
import { F } from '@/lib/formulas';
import { executar, useEstado } from '@/store/app';
import { visaoBancoComFaturas, visaoCartao } from '@/store/visoes';
import { abrirLancamento } from '@/store/lancamento';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, Selecao } from '@/components/ui/Campo';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Selo } from '@/components/ui/Selo';
import { Explicacao } from '@/components/ui/Metrica';
import { Icone } from '@/components/ui/Icone';

export default function Cartoes() {
  const e = useEstado();
  const [editar, setEditar] = useState<Cartao | 'novo' | null>(null);
  const ativos = e.cartoes.filter((c) => c.ativo);
  const inativos = e.cartoes.filter((c) => !c.ativo);
  const bancosBRL = e.contas.filter((c) => c.ativa && c.moeda === 'BRL');

  return (
    <Pagina titulo="Cartões" subtitulo="Compras no cartão não mexem no saldo do banco: vão para a fatura." acoes={<button type="button" className="btn-primario" onClick={() => setEditar('novo')} disabled={!bancosBRL.length}><Icone nome="adicionar" tamanho={18} /> Novo cartão</button>}>
      {!bancosBRL.length ? (
        <Vazio icone="banco" titulo="Cadastre um banco em BRL primeiro" acao={<Link to="/bancos" className="btn-primario">Ir para bancos</Link>}>Todo cartão precisa de um banco pagador.</Vazio>
      ) : ativos.length === 0 ? (
        <Vazio icone="cartao" titulo="Nenhum cartão" acao={<button type="button" className="btn-primario" onClick={() => setEditar('novo')}>Cadastrar cartão</button>}>Informe limite, dia de fechamento e de vencimento.</Vazio>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {ativos.map((c) => <CartaoItem key={c.id} c={c} aoEditar={() => setEditar(c)} />)}
        </ul>
      )}

      {inativos.length > 0 && (
        <Secao titulo="Arquivados">
          <ul className="cartao divide-y divide-borda">
            {inativos.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                <span className="truncate">{c.nome}</span>
                <button type="button" className="btn-secundario" onClick={() => executar((est) => definirCartaoAtivo(est, c.id, true), 'Cartão reativado.')}>Reativar</button>
              </li>
            ))}
          </ul>
        </Secao>
      )}
      {editar && <DialogoCartao cartao={editar === 'novo' ? undefined : editar} aoFechar={() => setEditar(null)} />}
    </Pagina>
  );
}

function CartaoItem({ c, aoEditar }: { c: Cartao; aoEditar: () => void }) {
  const e = useEstado();
  const v = visaoCartao(e, c.id);
  const faturas = e.faturas.filter((f) => f.cartaoId === c.id).sort((a, b) => b.ciclo.localeCompare(a.ciclo));
  const [verTodas, setVerTodas] = useState(false);
  const banco = e.contas.find((x) => x.id === c.bancoPagadorId);
  const pagar = visaoBancoComFaturas(e, c.bancoPagadorId);
  return (
    <li className="cartao min-w-0 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{c.nome}</h2>
          <p className="text-xs text-fraco">Fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" className="btn-fantasma px-2" onClick={aoEditar} aria-label={`Editar ${c.nome}`}><Icone nome="editar" tamanho={18} /></button>
          <button type="button" className="btn-fantasma px-2" onClick={() => executar((est) => definirCartaoAtivo(est, c.id, false), 'Cartão arquivado.')} aria-label={`Arquivar ${c.nome}`}><Icone nome="arquivo" tamanho={18} /></button>
        </div>
      </div>
      <button type="button" className="btn-primario mt-3 w-full sm:w-auto" onClick={() => abrirLancamento({ tipo: 'despesa', origem: { tipo: 'cartao', id: c.id } })}>
        <Icone nome="adicionar" tamanho={18} /> Gasto no cartão
      </button>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-xs text-fraco">Limite</dt><dd><Valor v={c.limite} modo="neutro" /></dd></div>
        <div>
          <dt className="flex items-center text-xs text-fraco">Disponível <Explicacao titulo="Limite disponível" formula={F.limiteDisponivel} periodo="agora" /></dt>
          <dd><Valor v={v.disponivel} /></dd>
        </div>
        <div>
          <dt className="text-xs text-fraco">Fatura aberta</dt>
          <dd>{v.aberta ? <Link className="underline underline-offset-2" to={`/faturas/${v.aberta.id}`}><Valor v={v.aberta.total} modo="neutro" /></Link> : <span className="num text-fraco">R$ 0,00</span>}</dd>
          {v.aberta && <dd className="text-xs text-fraco">vence <span className="num">{data(v.aberta.dataVencimento)}</span></dd>}
        </div>
      </dl>
      {banco && (
        <div className="mt-3 rounded-raio bg-surface2 p-3 text-sm">
          <p className="text-xs text-fraco">Banco pagador: {banco.nome}</p>
          <div className="mt-1 grid grid-cols-3 gap-2">
            <span><span className="block text-xs text-fraco">Saldo</span><Valor v={banco.saldoAtual} /></span>
            <span><span className="block text-xs text-fraco">Faturas a pagar</span><Valor v={pagar.emAberto} modo="neutro" /></span>
            <span><span className="block text-xs text-fraco">Sobra</span><Valor v={pagar.sobra} className="font-semibold" /></span>
          </div>
          <p className="mt-1 text-xs text-fraco">Soma as faturas em aberto de todos os cartões pagos por este banco.</p>
        </div>
      )}
      {faturas.length > 0 && (
        <div className="mt-3 border-t border-borda pt-2">
          <ul className="divide-y divide-borda">
            {(verTodas ? faturas : faturas.slice(0, 3)).map((f) => (
              <li key={f.id}>
                <Link to={`/faturas/${f.id}`} className="flex min-h-toque items-center justify-between gap-2 py-1 text-sm hover:underline">
                  <span className="flex items-center gap-2">{mesAno(f.ciclo)} <Selo tom={f.status === 'aberta' ? 'escopo' : 'neutro'}>{ROTULO_FATURA[f.status]}</Selo></span>
                  <span className="text-right"><Valor v={f.total} modo="neutro" />{f.status !== 'paga' && f.valorPago > 0 && <span className="block text-xs text-fraco">falta <span className="num">{moeda(valorEmAberto(f))}</span></span>}</span>
                </Link>
              </li>
            ))}
          </ul>
          {faturas.length > 3 && <button type="button" className="mt-1 text-sm underline" onClick={() => setVerTodas((x) => !x)}>{verTodas ? 'Menos' : `Todas as faturas (${faturas.length})`}</button>}
        </div>
      )}
    </li>
  );
}

function DialogoCartao({ cartao, aoFechar }: { cartao?: Cartao; aoFechar: () => void }) {
  const e = useEstado();
  const bancos = e.contas.filter((c) => c.ativa && c.moeda === 'BRL');
  const [nome, setNome] = useState(cartao?.nome ?? '');
  const [banco, setBanco] = useState(cartao?.bancoPagadorId ?? bancos[0]?.id ?? '');
  const [limite, setLimite] = useState(paraCampo(cartao?.limite));
  const [fech, setFech] = useState(String(cartao?.diaFechamento ?? 1));
  const [venc, setVenc] = useState(String(cartao?.diaVencimento ?? 10));
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const d = { nome, bancoPagadorId: banco, limite: lerValor(limite), diaFechamento: Number(fech), diaVencimento: Number(venc) };
    if (executar((est, ctx) => (cartao ? editarCartao(est, { ...d, id: cartao.id }) : criarCartao(est, d, ctx)), cartao ? 'Cartão atualizado.' : 'Cartão criado.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={cartao ? `Editar ${cartao.nome}` : 'Novo cartão'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-cartao" className="btn-primario">Salvar</button></>}>
      <form id="f-cartao" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus required maxLength={80} />
        <Selecao rotulo="Banco pagador" value={banco} onChange={(ev) => setBanco(ev.target.value)}>
          {bancos.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
        </Selecao>
        <CampoValor rotulo="Limite (BRL)" value={limite} onChange={(ev) => setLimite(ev.target.value)} />
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Dia de fechamento" type="number" inputMode="numeric" min={1} max={31} value={fech} onChange={(ev) => setFech(ev.target.value)} numerico />
          <Campo rotulo="Dia de vencimento" type="number" inputMode="numeric" min={1} max={31} value={venc} onChange={(ev) => setVenc(ev.target.value)} numerico />
        </div>
        <p className="text-xs text-fraco">Compras a partir do dia de fechamento entram na fatura do mês seguinte. Mudanças nos dias valem para faturas novas.</p>
      </form>
    </Modal>
  );
}
