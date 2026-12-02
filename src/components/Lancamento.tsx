/**
 * Lançamento rápido: bottom sheet no celular, modal no desktop.
 * Despesa simples em 3 toques: FAB → valor → Salvar (escopo, tipo, origem, categoria e data vêm pré-preenchidos).
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Escopo, OrigemTransacao } from '@/types/domain';
import { editarTransacao, lancar, type DadosLancamento } from '@/domain/financeiro';
import { atualizarConfig } from '@/domain/config';
import { excederiaTeto } from '@/lib/calc/categorias';
import { lerValor, moeda, paraCampo } from '@/lib/format';
import { executar, useApp, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { toast } from '@/store/toasts';
import { fecharLancamento, useLancamento, type PedidoLancamento } from '@/store/lancamento';
import { disponivelParaLancamento, gastoCategoriaNoMes, visaoCartao } from '@/store/visoes';
import { AreaTexto, CampoValor, Campo, Opcoes, Selecao } from './ui/Campo';
import { Modal } from './ui/Modal';
import { Icone } from './ui/Icone';

type Pedido = PedidoLancamento;

export function LancamentoRapido() {
  const pedido = useLancamento((s) => s.pedido);
  if (!pedido) return null;
  return <Formulario pedido={pedido} />;
}

function Formulario({ pedido }: { pedido: Pedido }) {
  const e = useEstado();
  const editando = pedido.editarId ? e.transacoes.find((t) => t.id === pedido.editarId) : undefined;
  const escopoAtual = e.config.acentoEscopo;

  const [escopo, setEscopo] = useState<Escopo>(editando?.escopo ?? (pedido.operacaoId ? 'operacional' : escopoAtual));
  const [tipo, setTipo] = useState<'despesa' | 'receita'>(
    (editando?.tipo as 'despesa' | 'receita' | undefined) ?? pedido.tipo ?? 'despesa',
  );
  const [valor, setValor] = useState(paraCampo(editando?.valor));
  const origemInicial = (): { tipo: OrigemTransacao; id: string } | null => {
    if (editando) return { tipo: editando.origem, id: (editando.origem === 'banco' ? editando.contaId : editando.cartaoId) ?? '' };
    const u = e.config.ultimaOrigem;
    if (u && (u.tipo === 'banco' ? e.contas.some((c) => c.id === u.id && c.ativa) : e.cartoes.some((c) => c.id === u.id && c.ativo))) return u;
    const c = [...e.contas].filter((x) => x.ativa).sort((a, b) => a.ordem - b.ordem)[0];
    return c ? { tipo: 'banco', id: c.id } : null;
  };
  const [origem, setOrigem] = useState(origemInicial);
  const [categoriaId, setCategoriaId] = useState<string>(editando?.categoriaId ?? e.config.ultimaCategoria?.[escopo] ?? '');
  const [data, setData] = useState(editando?.data ?? hojeISO());
  const [descricao, setDescricao] = useState(editando?.descricao ?? '');
  const [operacaoId, setOperacaoId] = useState(editando?.operacaoId ?? pedido.operacaoId ?? '');
  const [tentou, setTentou] = useState(false);

  // Trocar de escopo: receita só existe no operacional e categorias são por escopo.
  useEffect(() => {
    if (escopo === 'pessoal' && tipo === 'receita') setTipo('despesa');
    setCategoriaId((c) => {
      const cat = e.categorias.find((x) => x.id === c);
      return cat && cat.escopo === escopo ? c : (e.config.ultimaCategoria?.[escopo] ?? '');
    });
    if (escopo === 'pessoal') setOperacaoId('');
  }, [escopo, tipo, e.categorias, e.config.ultimaCategoria]);

  useEffect(() => {
    if (tipo === 'receita' && origem?.tipo === 'cartao') {
      const c = e.contas.find((x) => x.ativa);
      setOrigem(c ? { tipo: 'banco', id: c.id } : null);
    }
  }, [tipo, origem, e.contas]);

  const contas = useMemo(() => [...e.contas].filter((c) => c.ativa).sort((a, b) => a.moeda.localeCompare(b.moeda) || a.ordem - b.ordem), [e.contas]);
  const cartoes = e.cartoes.filter((c) => c.ativo);
  const categorias = e.categorias.filter((c) => c.escopo === escopo && !c.arquivada);
  const operacoes = e.operacoes.filter((o) => o.status !== 'encerrada' || o.id === operacaoId);

  const v = lerValor(valor);
  const erroValor = !(v > 0) ? 'Informe um valor maior que zero.' : null;
  const erroOrigem = !origem ? 'Escolha um banco ou cartão.' : null;

  const cartaoSel = origem?.tipo === 'cartao' ? origem.id : null;
  const disponivel = useMemo(() => (cartaoSel ? disponivelParaLancamento(e, cartaoSel, editando?.id) : null), [e, cartaoSel, editando]);
  const erroLimite = disponivel !== null && v > 0 && v > disponivel ? `Limite insuficiente: disponível ${moeda(disponivel)}.` : null;

  const categoria = categorias.find((c) => c.id === categoriaId);
  const gastoCat = categoria ? gastoCategoriaNoMes(e, categoria, data, editando?.id) : 0;
  const estouraTeto = tipo === 'despesa' && categoria && v > 0 && excederiaTeto(categoria.tetoMensal, gastoCat, v);

  const moedaOrigem = origem?.tipo === 'banco' ? (e.contas.find((c) => c.id === origem.id)?.moeda ?? 'BRL') : 'BRL';

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    setTentou(true);
    if (erroValor || erroOrigem || erroLimite || !origem) return;
    const dados: DadosLancamento = {
      escopo,
      tipo,
      valor: v,
      data,
      categoriaId: categoriaId || undefined,
      origem: origem.tipo,
      contaId: origem.tipo === 'banco' ? origem.id : undefined,
      cartaoId: origem.tipo === 'cartao' ? origem.id : undefined,
      operacaoId: escopo === 'operacional' && operacaoId ? operacaoId : undefined,
      descricao,
    };
    const ok = executar((est, ctx) => {
      const novo = editando ? editarTransacao(est, editando.id, dados, ctx) : lancar(est, dados, ctx).estado;
      return atualizarConfig(novo, {
        ultimaOrigem: { tipo: origem.tipo, id: origem.id },
        ultimaCategoria: { ...est.config.ultimaCategoria, ...(categoriaId ? { [escopo]: categoriaId } : {}) },
      });
    });
    if (!ok) return;
    const depois = useApp.getState().estado!;
    if (origem.tipo === 'banco') {
      const c = depois.contas.find((x) => x.id === origem.id)!;
      toast(`${editando ? 'Atualizado' : 'Salvo'}. Saldo ${c.nome}: ${moeda(c.saldoAtual, c.moeda)}`);
    } else {
      const c = depois.cartoes.find((x) => x.id === origem.id)!;
      toast(`${editando ? 'Atualizado' : 'Salvo'}. Disponível no ${c.nome}: ${moeda(visaoCartao(depois, c.id).disponivel)}`);
    }
    if (estouraTeto && categoria) toast(`Teto de ${categoria.nome} excedido neste mês.`, 'alerta');
    fecharLancamento();
  }

  const semOrigens = contas.length === 0 && cartoes.length === 0;

  return (
    <Modal
      aberto
      aoFechar={fecharLancamento}
      titulo={editando ? 'Editar lançamento' : 'Novo lançamento'}
      rodape={
        <>
          <button type="button" className="btn-secundario" onClick={fecharLancamento}>
            Cancelar
          </button>
          <button type="submit" form="form-lancamento" className="btn-primario min-w-[120px]" disabled={semOrigens}>
            Salvar
          </button>
        </>
      }
    >
      {semOrigens ? (
        <p className="text-sm">
          Cadastre um banco ou cartão antes de lançar. Vá em <strong>Bancos</strong> ou <strong>Cartões</strong>.
        </p>
      ) : (
        <form id="form-lancamento" onSubmit={salvar} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Opcoes
              rotulo="Escopo"
              valor={escopo}
              aoMudar={setEscopo}
              opcoes={[
                { valor: 'pessoal', rotulo: 'Pessoal' },
                { valor: 'operacional', rotulo: 'Operacional' },
              ]}
            />
            <Opcoes
              rotulo="Tipo"
              valor={tipo}
              aoMudar={setTipo}
              opcoes={
                escopo === 'operacional'
                  ? [
                      { valor: 'despesa', rotulo: 'Despesa' },
                      { valor: 'receita', rotulo: 'Receita' },
                    ]
                  : [{ valor: 'despesa', rotulo: 'Despesa' }]
              }
            />
          </div>

          <CampoValor
            rotulo={`Valor (${moedaOrigem})`}
            value={valor}
            onChange={(ev) => setValor(ev.target.value)}
            autoFocus
            erro={tentou ? erroValor : null}
            enterKeyHint="done"
          />

          <fieldset className="min-w-0">
            <legend className="rotulo">Pagar com</legend>
            <div className="flex flex-wrap gap-2">
              {contas.map((c) => (
                <button key={c.id} type="button" className="chip" aria-pressed={origem?.tipo === 'banco' && origem.id === c.id} onClick={() => setOrigem({ tipo: 'banco', id: c.id })}>
                  <Icone nome="banco" tamanho={14} /> {c.nome}
                  {c.moeda === 'USDT' && <span className="text-xs opacity-80">USDT</span>}
                </button>
              ))}
              {tipo === 'despesa' &&
                cartoes.map((c) => (
                  <button key={c.id} type="button" className="chip" aria-pressed={origem?.tipo === 'cartao' && origem.id === c.id} onClick={() => setOrigem({ tipo: 'cartao', id: c.id })}>
                    <Icone nome="cartao" tamanho={14} /> {c.nome}
                  </button>
                ))}
            </div>
            {disponivel !== null && !erroLimite && <p className="mt-1 text-xs text-fraco">Disponível no cartão: <span className="num">{moeda(disponivel)}</span></p>}
            {(erroLimite || (tentou && erroOrigem)) && (
              <p className="mt-1 text-xs font-medium text-neg" role="alert">
                {erroLimite ?? erroOrigem}
              </p>
            )}
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="rotulo">Categoria</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip" aria-pressed={categoriaId === ''} onClick={() => setCategoriaId('')}>
                Sem categoria
              </button>
              {categorias.map((c) => (
                <button key={c.id} type="button" className="chip" aria-pressed={categoriaId === c.id} onClick={() => setCategoriaId(c.id)}>
                  <span aria-hidden>{c.icone}</span> {c.nome}
                </button>
              ))}
            </div>
            {estouraTeto && categoria && (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-alerta" role="status">
                <Icone nome="alerta" tamanho={14} /> Este lançamento passa o teto de {categoria.nome} ({moeda(categoria.tetoMensal ?? 0)}/mês).
              </p>
            )}
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Data" type="date" value={data} onChange={(ev) => setData(ev.target.value)} required />
            {escopo === 'operacional' && (
              <Selecao rotulo="Operação (opcional)" value={operacaoId} onChange={(ev) => setOperacaoId(ev.target.value)} dica="Só etiqueta o lançamento. Receita e custo da operação vêm do diário.">
                <option value="">Nenhuma</option>
                {operacoes.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </Selecao>
            )}
          </div>
          <AreaTexto rotulo="Descrição (opcional)" value={descricao} onChange={(ev) => setDescricao(ev.target.value)} rows={2} maxLength={300} />
        </form>
      )}
    </Modal>
  );
}
