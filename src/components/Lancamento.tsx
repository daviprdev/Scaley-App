/**
 * Lançamento rápido (gasto ou ganho): bottom sheet no celular, modal no desktop.
 * Gasto simples em 3 toques: botão → valor → Salvar. Banco, categoria e data (hoje) vêm pré-preenchidos.
 * Pessoal e operação estão unificados: o grupo do lançamento vem da categoria escolhida.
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
import { AreaTexto, CampoValor, Campo, Selecao } from './ui/Campo';
import { Modal } from './ui/Modal';
import { Icone } from './ui/Icone';

export function LancamentoRapido() {
  const pedido = useLancamento((s) => s.pedido);
  if (!pedido) return null;
  return <Formulario pedido={pedido} />;
}

function Formulario({ pedido }: { pedido: PedidoLancamento }) {
  const e = useEstado();
  const editando = pedido.editarId ? e.transacoes.find((t) => t.id === pedido.editarId) : undefined;

  const [tipo, setTipo] = useState<'despesa' | 'receita'>((editando?.tipo as 'despesa' | 'receita' | undefined) ?? pedido.tipo ?? 'despesa');
  const [valor, setValor] = useState(paraCampo(editando?.valor));
  const origemInicial = (): { tipo: OrigemTransacao; id: string } | null => {
    if (editando) return { tipo: editando.origem, id: (editando.origem === 'banco' ? editando.contaId : editando.cartaoId) ?? '' };
    if (pedido.origem) return pedido.origem;
    const u = e.config.ultimaOrigem;
    if (u && (u.tipo === 'banco' ? e.contas.some((c) => c.id === u.id && c.ativa) : e.cartoes.some((c) => c.id === u.id && c.ativo))) {
      if (!(u.tipo === 'cartao' && (pedido.tipo ?? 'despesa') === 'receita')) return u;
    }
    const c = [...e.contas].filter((x) => x.ativa).sort((a, b) => a.ordem - b.ordem)[0];
    return c ? { tipo: 'banco', id: c.id } : null;
  };
  const [origem, setOrigem] = useState(origemInicial);
  // Memória da última categoria: a chave 'pessoal' guarda a de gastos e 'operacional' a de ganhos.
  const ultimaCat = (t: 'despesa' | 'receita') => (t === 'despesa' ? e.config.ultimaCategoria?.pessoal : e.config.ultimaCategoria?.operacional) ?? '';
  const [categoriaId, setCategoriaId] = useState<string>(editando ? (editando.categoriaId ?? '') : ultimaCat(tipo));
  const [data, setData] = useState(editando?.data ?? hojeISO());
  const [descricao, setDescricao] = useState(editando?.descricao ?? '');
  const [operacaoId, setOperacaoId] = useState(editando?.operacaoId ?? pedido.operacaoId ?? '');
  const [gatewayId, setGatewayId] = useState(editando?.gatewayId ?? '');
  const [mais, setMais] = useState(!!editando?.operacaoId || !!pedido.operacaoId);
  const [tentou, setTentou] = useState(false);

  useEffect(() => {
    if (tipo === 'receita' && origem?.tipo === 'cartao') {
      const c = e.contas.find((x) => x.ativa);
      setOrigem(c ? { tipo: 'banco', id: c.id } : null);
    }
  }, [tipo, origem, e.contas]);

  const contas = useMemo(() => [...e.contas].filter((c) => c.ativa).sort((a, b) => a.moeda.localeCompare(b.moeda) || a.ordem - b.ordem), [e.contas]);
  const cartoes = e.cartoes.filter((c) => c.ativo);
  const categorias = e.categorias.filter((c) => !c.arquivada).sort((a, b) => a.escopo.localeCompare(b.escopo) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const operacoes = e.operacoes.filter((o) => o.status !== 'encerrada' || o.id === operacaoId);
  const gatewaysAtivos = e.gateways.filter((g) => g.ativo || g.id === gatewayId);
  const categoria = categorias.find((c) => c.id === categoriaId);
  const escopo: Escopo = categoria?.escopo ?? (operacaoId ? 'operacional' : (editando?.escopo ?? 'pessoal'));

  const v = lerValor(valor);
  const erroValor = !(v > 0) ? 'Informe um valor maior que zero.' : null;
  const erroOrigem = !origem ? 'Escolha um banco ou cartão.' : null;
  const cartaoSel = origem?.tipo === 'cartao' ? origem.id : null;
  const disponivel = useMemo(() => (cartaoSel ? disponivelParaLancamento(e, cartaoSel, editando?.id) : null), [e, cartaoSel, editando]);
  const erroLimite = disponivel !== null && v > 0 && v > disponivel ? `Limite insuficiente: disponível ${moeda(disponivel)}.` : null;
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
      operacaoId: operacaoId || undefined,
      gatewayId: gatewayId || undefined,
      descricao,
    };
    const chaveCat = tipo === 'despesa' ? 'pessoal' : 'operacional';
    const ok = executar((est, ctx) => {
      const novo = editando ? editarTransacao(est, editando.id, dados, ctx) : lancar(est, dados, ctx).estado;
      return atualizarConfig(novo, {
        ultimaOrigem: { tipo: origem.tipo, id: origem.id },
        ultimaCategoria: { ...est.config.ultimaCategoria, [chaveCat]: categoriaId || undefined },
      });
    });
    if (!ok) return;
    const depois = useApp.getState().estado!;
    const rotulo = editando ? 'Atualizado' : tipo === 'despesa' ? 'Gasto salvo' : 'Ganho salvo';
    if (origem.tipo === 'banco') {
      const c = depois.contas.find((x) => x.id === origem.id)!;
      toast(`${rotulo}. Saldo ${c.nome}: ${moeda(c.saldoAtual, c.moeda)}`);
    } else {
      const c = depois.cartoes.find((x) => x.id === origem.id)!;
      toast(`${rotulo}. Disponível no ${c.nome}: ${moeda(visaoCartao(depois, c.id).disponivel)}`);
    }
    fecharLancamento();
  }

  const semOrigens = contas.length === 0 && cartoes.length === 0;
  const titulo = editando ? 'Editar lançamento' : tipo === 'despesa' ? 'Novo gasto' : 'Novo ganho';

  return (
    <Modal
      aberto
      aoFechar={fecharLancamento}
      titulo={titulo}
      rodape={
        <>
          <button type="button" className="btn-secundario" onClick={fecharLancamento}>Cancelar</button>
          <button type="submit" form="form-lancamento" className="btn-primario min-w-[120px]" disabled={semOrigens}>Salvar</button>
        </>
      }
    >
      {semOrigens ? (
        <p className="text-sm">Cadastre um banco antes de lançar. Vá em <strong>Bancos</strong> → Nova conta.</p>
      ) : (
        <form id="form-lancamento" onSubmit={salvar} className="flex flex-col gap-4" noValidate>
          <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-2 gap-2">
            {(['despesa', 'receita'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tipo === t}
                onClick={() => { setTipo(t); if (!editando) setCategoriaId(ultimaCat(t)); }}
                className={`flex min-h-[52px] items-center justify-center gap-2 rounded-raio border-2 text-base font-semibold ${
                  tipo === t ? (t === 'despesa' ? 'border-[color:var(--negativo)] text-neg' : 'border-[color:var(--positivo)] text-pos') : 'border-borda text-fraco'
                }`}
              >
                <span aria-hidden className="text-xl leading-none">{t === 'despesa' ? '−' : '+'}</span>
                {t === 'despesa' ? 'Gasto' : 'Ganho'}
              </button>
            ))}
          </div>

          <CampoValor rotulo={`Valor (${moedaOrigem})`} value={valor} onChange={(ev) => setValor(ev.target.value)} autoFocus erro={tentou ? erroValor : null} enterKeyHint="done" />

          <fieldset className="min-w-0">
            <legend className="rotulo">{tipo === 'despesa' ? 'Saiu de' : 'Entrou em'}</legend>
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
            {(erroLimite || (tentou && erroOrigem)) && <p className="mt-1 text-xs font-medium text-neg" role="alert">{erroLimite ?? erroOrigem}</p>}
          </fieldset>

          <Campo rotulo="Data" type="date" value={data} onChange={(ev) => setData(ev.target.value)} required dica={data === hojeISO() ? 'Hoje' : undefined} />

          <fieldset className="min-w-0">
            <legend className="rotulo">Categoria (opcional)</legend>
            <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
              <button type="button" className="chip" aria-pressed={categoriaId === ''} onClick={() => setCategoriaId('')}>Sem categoria</button>
              {categorias.map((c) => (
                <button key={c.id} type="button" className="chip" aria-pressed={categoriaId === c.id} onClick={() => setCategoriaId(c.id)}>
                  <span aria-hidden>{c.icone}</span> {c.nome}
                  {c.escopo === 'operacional' && <span className="text-[10px] uppercase opacity-70">op</span>}
                </button>
              ))}
            </div>
            {estouraTeto && categoria && (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-alerta" role="status">
                <Icone nome="alerta" tamanho={14} /> Passa o teto de {categoria.nome} ({moeda(categoria.tetoMensal ?? 0)}/mês).
              </p>
            )}
          </fieldset>

          {!mais ? (
            <button type="button" className="btn-fantasma self-start px-2 text-sm" onClick={() => setMais(true)} aria-expanded={false}>+ Descrição e operação</button>
          ) : (
            <>
              <AreaTexto rotulo="Descrição (opcional)" value={descricao} onChange={(ev) => setDescricao(ev.target.value)} rows={2} maxLength={300} />
              {operacoes.length > 0 && (
                <Selecao rotulo="Operação (opcional)" value={operacaoId} onChange={(ev) => setOperacaoId(ev.target.value)} dica="Etiqueta o lançamento. Churn e ROI da operação vêm do diário.">
                  <option value="">Nenhuma</option>
                  {operacoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                </Selecao>
              )}
              {gatewaysAtivos.length > 0 && (
                <Selecao
                  rotulo="Gateway (opcional)"
                  value={gatewayId}
                  onChange={(ev) => setGatewayId(ev.target.value)}
                  dica={tipo === 'receita' ? 'Por qual gateway o dinheiro entrou. Acompanhe o sacado/a sacar em Gateways.' : 'Marca o saque/retirada deste gateway.'}
                >
                  <option value="">Nenhum</option>
                  {gatewaysAtivos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                </Selecao>
              )}
            </>
          )}
        </form>
      )}
    </Modal>
  );
}
