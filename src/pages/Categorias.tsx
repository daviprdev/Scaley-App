import { useMemo, useState, type FormEvent } from 'react';
import type { Categoria, Escopo, TipoCategoria } from '@/types/domain';
import { criarCategoria, definirCategoriaArquivada, editarCategoria, excluirCategoria } from '@/domain/financeiro';
import { gastoPorCategoriaNoMes, mesDe } from '@/lib/calc';
import { lerValor, paraCampo } from '@/lib/format';
import { executar, useEscopo, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { Pagina } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, Opcoes } from '@/components/ui/Campo';
import { Lista } from '@/components/ui/Lista';
import { Valor } from '@/components/ui/Valor';
import { Selo } from '@/components/ui/Selo';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';

const ICONES = ['🏠', '🛒', '🚗', '💊', '🎬', '🔁', '•', '🌐', '✉️', '👤', '📶', '🧑‍💻', '🧰', '🍔', '✈️', '📚', '🐶', '💡', '📱', '🎁'];
const CORES = ['#8B93A1', '#7C8DB5', '#8AA39B', '#A59482', '#9B8BB0', '#A08A8A', '#8C9C7A'];

export default function Categorias() {
  const e = useEstado();
  const escopoGlobal = useEscopo();
  const [escopo, setEscopo] = useState<Escopo>(escopoGlobal);
  const [editar, setEditar] = useState<Categoria | 'nova' | null>(null);
  const [verArquivadas, setVerArquivadas] = useState(false);
  const gastos = useMemo(() => gastoPorCategoriaNoMes(e.transacoes, mesDe(hojeISO()), escopo), [e.transacoes, escopo]);
  const itens = e.categorias.filter((c) => c.escopo === escopo && (verArquivadas || !c.arquivada));

  async function excluir(c: Categoria) {
    if (!(await confirmar({ titulo: `Excluir ${c.nome}?`, texto: 'Só é possível excluir categorias sem lançamentos. As demais podem ser arquivadas.', perigo: true, confirmar: 'Excluir' }))) return;
    executar((est) => excluirCategoria(est, c.id), 'Categoria excluída.');
  }

  return (
    <Pagina titulo="Categorias" acoes={<button type="button" className="btn-primario" onClick={() => setEditar('nova')}><Icone nome="adicionar" tamanho={18} /> Nova</button>}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Opcoes rotulo="Escopo" valor={escopo} aoMudar={setEscopo} opcoes={[{ valor: 'pessoal', rotulo: 'Pessoal' }, { valor: 'operacional', rotulo: 'Operacional' }]} />
        <label className="flex min-h-toque items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={verArquivadas} onChange={(ev) => setVerArquivadas(ev.target.checked)} /> Mostrar arquivadas</label>
      </div>
      <Lista
        rotulo="Categorias"
        itens={itens}
        chave={(c) => c.id}
        ordemInicial={{ chave: 'nome' }}
        colunas={[
          { chave: 'nome', titulo: 'Categoria', render: (c) => <span className="flex items-center gap-2"><span aria-hidden>{c.icone}</span>{c.nome}{c.arquivada && <Selo>Arquivada</Selo>}</span>, ordenar: (c) => c.nome },
          { chave: 'tipo', titulo: 'Tipo', render: (c) => (c.tipo === 'fixo' ? 'Fixo' : 'Variável'), ordenar: (c) => c.tipo, classe: 'w-[110px]' },
          { chave: 'gasto', titulo: 'Gasto no mês', render: (c) => <Valor v={gastos.get(c.id) ?? 0} modo="neutro" />, ordenar: (c) => gastos.get(c.id) ?? 0, direita: true, classe: 'w-[150px]' },
          { chave: 'teto', titulo: 'Teto', render: (c) => <TetoCelula c={c} gasto={gastos.get(c.id) ?? 0} />, ordenar: (c) => c.tetoMensal ?? 0, direita: true, classe: 'w-[170px]' },
        ]}
        cartao={(c) => (
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2"><span aria-hidden className="text-lg">{c.icone}</span><span className="min-w-0"><span className="block truncate font-medium">{c.nome}</span><span className="text-xs text-fraco">{c.tipo === 'fixo' ? 'Fixo' : 'Variável'}{c.arquivada ? ' · arquivada' : ''}</span></span></span>
            <span className="flex flex-col items-end text-sm"><Valor v={gastos.get(c.id) ?? 0} modo="neutro" /><TetoCelula c={c} gasto={gastos.get(c.id) ?? 0} /></span>
          </div>
        )}
        acoes={[
          { rotulo: 'Editar', icone: 'editar', aoClicar: (c) => setEditar(c) },
          { rotulo: 'Arquivar', icone: 'arquivo', aoClicar: (c) => executar((est) => definirCategoriaArquivada(est, c.id, true), 'Categoria arquivada.'), oculta: (c) => !!c.arquivada },
          { rotulo: 'Reativar', icone: 'ok', aoClicar: (c) => executar((est) => definirCategoriaArquivada(est, c.id, false), 'Categoria reativada.'), oculta: (c) => !c.arquivada },
          { rotulo: 'Excluir', icone: 'lixo', perigo: true, aoClicar: (c) => void excluir(c), oculta: (c) => e.transacoes.some((t) => t.categoriaId === c.id) },
        ]}
      />
      {editar && <DialogoCategoria categoria={editar === 'nova' ? undefined : editar} escopo={escopo} aoFechar={() => setEditar(null)} />}
    </Pagina>
  );
}

function TetoCelula({ c, gasto }: { c: Categoria; gasto: number }) {
  if (!c.tetoMensal) return <span className="text-xs text-fraco">sem teto</span>;
  const estourou = gasto > c.tetoMensal;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      {estourou && <Selo tom="alerta" icone="alerta">Estourou</Selo>}
      <span className="text-fraco">teto</span> <Valor v={c.tetoMensal} modo="neutro" />
    </span>
  );
}

function DialogoCategoria({ categoria, escopo, aoFechar }: { categoria?: Categoria; escopo: Escopo; aoFechar: () => void }) {
  const [nome, setNome] = useState(categoria?.nome ?? '');
  const [esc, setEsc] = useState<Escopo>(categoria?.escopo ?? escopo);
  const [tipo, setTipo] = useState<TipoCategoria>(categoria?.tipo ?? 'variavel');
  const [icone, setIcone] = useState(categoria?.icone ?? '•');
  const [cor, setCor] = useState(categoria?.cor ?? CORES[0]!);
  const [teto, setTeto] = useState(paraCampo(categoria?.tetoMensal));
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const t = teto.trim() ? lerValor(teto) : undefined;
    const d = { nome, escopo: esc, tipo, icone, cor, tetoMensal: t };
    if (executar((est, ctx) => (categoria ? editarCategoria(est, { ...d, id: categoria.id }) : criarCategoria(est, d, ctx)), 'Categoria salva.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={categoria ? `Editar ${categoria.nome}` : 'Nova categoria'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-cat" className="btn-primario">Salvar</button></>}>
      <form id="f-cat" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus required maxLength={60} />
        <Opcoes rotulo="Escopo" valor={esc} aoMudar={setEsc} opcoes={[{ valor: 'pessoal', rotulo: 'Pessoal' }, { valor: 'operacional', rotulo: 'Operacional' }]} />
        <Opcoes rotulo="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[{ valor: 'fixo', rotulo: 'Fixo' }, { valor: 'variavel', rotulo: 'Variável' }]} />
        <fieldset><legend className="rotulo">Ícone</legend>
          <div className="flex flex-wrap gap-1">
            {ICONES.map((i) => <button key={i} type="button" className="chip min-w-toque justify-center px-0 text-lg" aria-pressed={icone === i} aria-label={`Ícone ${i}`} onClick={() => setIcone(i)}>{i}</button>)}
          </div>
        </fieldset>
        <fieldset><legend className="rotulo">Cor</legend>
          <div className="flex flex-wrap gap-2">
            {CORES.map((c) => <button key={c} type="button" className="h-11 w-11 rounded-full border-2" style={{ background: c, borderColor: cor === c ? 'var(--texto)' : 'transparent' }} aria-pressed={cor === c} aria-label={`Cor ${c}`} onClick={() => setCor(c)} />)}
          </div>
        </fieldset>
        <CampoValor rotulo="Teto mensal (opcional, BRL)" value={teto} onChange={(ev) => setTeto(ev.target.value)} dica="Gera alerta no painel e na hora de lançar quando passar." />
      </form>
    </Modal>
  );
}
