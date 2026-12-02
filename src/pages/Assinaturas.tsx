import { useState, type FormEvent } from 'react';
import type { Assinatura, Escopo, OrigemTransacao } from '@/types/domain';
import { criarAssinatura, definirAssinaturaAtiva, editarAssinatura, excluirAssinatura } from '@/domain/assinaturas';
import { proximoVencimentoAssinatura } from '@/lib/calc/assinaturas';
import { data, lerValor, moeda, paraCampo } from '@/lib/format';
import { F } from '@/lib/formulas';
import { executar, useApp, useEscopo, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { visaoGlobais } from '@/store/visoes';
import { Pagina } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, Opcoes, Selecao } from '@/components/ui/Campo';
import { Lista } from '@/components/ui/Lista';
import { Valor } from '@/components/ui/Valor';
import { Selo } from '@/components/ui/Selo';
import { Vazio } from '@/components/ui/Vazio';
import { Metrica } from '@/components/ui/Metrica';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';

export default function Assinaturas() {
  const e = useEstado();
  const hoje = hojeISO();
  const [editar, setEditar] = useState<Assinatura | 'nova' | null>(null);
  const g = visaoGlobais(e, hoje);
  const temOrigem = e.contas.some((c) => c.ativa) || e.cartoes.some((c) => c.ativo);
  const origemNome = (a: Assinatura) => (a.origemPagamento.tipo === 'banco' ? e.contas : e.cartoes).find((x) => x.id === a.origemPagamento.id)?.nome ?? '?';

  return (
    <Pagina titulo="Assinaturas" subtitulo="Geradas automaticamente no dia do vencimento, uma vez por mês." acoes={<button type="button" className="btn-primario" disabled={!temOrigem} onClick={() => setEditar('nova')}><Icone nome="adicionar" tamanho={18} /> Nova</button>}>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Metrica rotulo="Custo fixo diário (operacional)" valor={<Valor v={g.custoFixoDiario} modo="neutro" />} formula={F.custoFixo} periodo="assinaturas ativas + últimos 30 dias" />
      </div>
      {e.assinaturas.length === 0 ? (
        <Vazio icone="recorrente" titulo="Nenhuma assinatura" acao={temOrigem ? <button type="button" className="btn-primario" onClick={() => setEditar('nova')}>Cadastrar</button> : undefined}>
          {temOrigem ? 'Supabase, Claude, AdsPower, internet… As operacionais entram no custo fixo diário.' : 'Cadastre um banco ou cartão antes.'}
        </Vazio>
      ) : (
        <Lista
          rotulo="Assinaturas"
          itens={e.assinaturas}
          chave={(a) => a.id}
          ordemInicial={{ chave: 'nome' }}
          colunas={[
            { chave: 'nome', titulo: 'Nome', render: (a) => <span className="flex items-center gap-2">{a.nome}{!a.ativa && <Selo>Pausada</Selo>}</span>, ordenar: (a) => a.nome },
            { chave: 'escopo', titulo: 'Escopo', render: (a) => (a.escopo === 'pessoal' ? 'Pessoal' : 'Operacional'), ordenar: (a) => a.escopo, classe: 'w-[120px]' },
            { chave: 'origem', titulo: 'Pago com', render: origemNome, ordenar: origemNome },
            { chave: 'prox', titulo: 'Próximo', render: (a) => (a.ativa ? <span className="num">{data(proximoVencimentoAssinatura(a, hoje))}</span> : '—'), ordenar: (a) => proximoVencimentoAssinatura(a, hoje), classe: 'w-[120px]' },
            { chave: 'valor', titulo: 'Valor', render: (a) => <Valor v={a.valor} modo="neutro" />, ordenar: (a) => a.valor, direita: true, classe: 'w-[130px]' },
          ]}
          cartao={(a) => (
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0"><span className="flex items-center gap-2 font-medium"><span className="truncate">{a.nome}</span>{!a.ativa && <Selo>Pausada</Selo>}</span><span className="text-xs text-fraco">dia {a.diaVencimento} · {origemNome(a)} · {a.escopo}</span></span>
              <Valor v={a.valor} modo="neutro" />
            </div>
          )}
          acoes={[
            { rotulo: 'Editar', icone: 'editar', aoClicar: (a) => setEditar(a) },
            { rotulo: 'Pausar', icone: 'cadeado', aoClicar: (a) => executar((est, ctx) => definirAssinaturaAtiva(est, a.id, false, ctx), 'Assinatura pausada.'), oculta: (a) => !a.ativa },
            { rotulo: 'Retomar', icone: 'ok', aoClicar: (a) => { executar((est, ctx) => definirAssinaturaAtiva(est, a.id, true, ctx), 'Assinatura retomada.'); useApp.getState().rodarRotinas(); }, oculta: (a) => a.ativa },
            { rotulo: 'Excluir', icone: 'lixo', perigo: true, aoClicar: async (a) => { if (await confirmar({ titulo: `Excluir ${a.nome}?`, texto: 'Lançamentos já gerados continuam no histórico.', perigo: true, confirmar: 'Excluir' })) executar((est) => excluirAssinatura(est, a.id), 'Assinatura excluída.'); } },
          ]}
        />
      )}
      {editar && <DialogoAssinatura assinatura={editar === 'nova' ? undefined : editar} aoFechar={() => setEditar(null)} />}
    </Pagina>
  );
}

function DialogoAssinatura({ assinatura, aoFechar }: { assinatura?: Assinatura; aoFechar: () => void }) {
  const e = useEstado();
  const escopoAtual = useEscopo();
  const [nome, setNome] = useState(assinatura?.nome ?? '');
  const [valor, setValor] = useState(paraCampo(assinatura?.valor));
  const [escopo, setEscopo] = useState<Escopo>(assinatura?.escopo ?? escopoAtual);
  const cats = e.categorias.filter((c) => c.escopo === escopo && !c.arquivada);
  const [categoriaId, setCategoriaId] = useState(assinatura?.categoriaId ?? '');
  const catValida = cats.some((c) => c.id === categoriaId) ? categoriaId : (cats.find((c) => /assinatura/i.test(c.nome))?.id ?? cats[0]?.id ?? '');
  const [dia, setDia] = useState(String(assinatura?.diaVencimento ?? 10));
  const origens = [
    ...e.contas.filter((c) => c.ativa && c.moeda === 'BRL').map((c) => ({ chave: `banco:${c.id}`, rotulo: `🏦 ${c.nome}` })),
    ...e.cartoes.filter((c) => c.ativo).map((c) => ({ chave: `cartao:${c.id}`, rotulo: `💳 ${c.nome}` })),
  ];
  const [origem, setOrigem] = useState(assinatura ? `${assinatura.origemPagamento.tipo}:${assinatura.origemPagamento.id}` : (origens[0]?.chave ?? ''));
  const [primeira, setPrimeira] = useState<'esteMes' | 'proximoMes'>('proximoMes');

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const [tipo, id] = origem.split(':') as [OrigemTransacao, string];
    const d = { nome, valor: lerValor(valor), escopo, categoriaId: catValida, diaVencimento: Number(dia), origemPagamento: { tipo, id } };
    const ok = executar((est, ctx) => (assinatura ? editarAssinatura(est, { ...d, id: assinatura.id }) : criarAssinatura(est, { ...d, primeiraCobranca: primeira }, ctx)), 'Assinatura salva.');
    if (ok) {
      useApp.getState().rodarRotinas();
      aoFechar();
    }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={assinatura ? `Editar ${assinatura.nome}` : 'Nova assinatura'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-ass" className="btn-primario">Salvar</button></>}>
      <form id="f-ass" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus required maxLength={80} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CampoValor rotulo="Valor mensal (BRL)" value={valor} onChange={(ev) => setValor(ev.target.value)} />
          <Campo rotulo="Dia do vencimento" type="number" inputMode="numeric" min={1} max={31} value={dia} onChange={(ev) => setDia(ev.target.value)} numerico />
        </div>
        <Opcoes rotulo="Escopo" valor={escopo} aoMudar={setEscopo} opcoes={[{ valor: 'pessoal', rotulo: 'Pessoal' }, { valor: 'operacional', rotulo: 'Operacional' }]} />
        <Selecao rotulo="Categoria" value={catValida} onChange={(ev) => setCategoriaId(ev.target.value)}>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.icone} {c.nome}</option>)}
        </Selecao>
        <Selecao rotulo="Pagar com" value={origem} onChange={(ev) => setOrigem(ev.target.value)}>
          {origens.map((o) => <option key={o.chave} value={o.chave}>{o.rotulo}</option>)}
        </Selecao>
        {!assinatura && (
          <Opcoes rotulo="Primeira cobrança" valor={primeira} aoMudar={setPrimeira} opcoes={[{ valor: 'proximoMes', rotulo: 'Próximo mês' }, { valor: 'esteMes', rotulo: 'Este mês' }]} />
        )}
        {!assinatura && primeira === 'esteMes' && <p className="text-xs text-fraco">Se o dia {dia} deste mês já passou, o lançamento de <span className="num">{moeda(lerValor(valor) || 0)}</span> é gerado agora.</p>}
      </form>
    </Modal>
  );
}
