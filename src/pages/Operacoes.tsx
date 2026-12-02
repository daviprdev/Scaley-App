import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Operacao, StatusOperacao } from '@/types/domain';
import { criarOperacao, editarOperacao } from '@/domain/operacoes';
import { lerValor, paraCampo, pct } from '@/lib/format';
import { executar, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { visaoGlobais, visaoOperacao } from '@/store/visoes';
import { Pagina } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { AreaTexto, Campo, CampoValor, Selecao } from '@/components/ui/Campo';
import { Lista } from '@/components/ui/Lista';
import { Valor } from '@/components/ui/Valor';
import { Vazio } from '@/components/ui/Vazio';
import { Icone } from '@/components/ui/Icone';
import { SeloStatus, SelosSaude } from '@/components/SeloSaude';
import { ROTULO_STATUS } from '@/lib/rotulos';

export default function Operacoes() {
  const e = useEstado();
  const navegar = useNavigate();
  const [nova, setNova] = useState(false);
  const [filtro, setFiltro] = useState<StatusOperacao | 'todas'>('todas');
  const fixo = useMemo(() => visaoGlobais(e, hojeISO()).custoFixoDiario, [e]);
  const visoes = useMemo(() => e.operacoes.filter((o) => filtro === 'todas' || o.status === filtro).map((o) => visaoOperacao(e, o, fixo)), [e, filtro, fixo]);

  return (
    <Pagina titulo="Operações" subtitulo="Operações mortas e encerradas continuam visíveis e somando histórico." acoes={<button type="button" className="btn-primario" onClick={() => setNova(true)}><Icone nome="adicionar" tamanho={18} /> Nova operação</button>}>
      <div className="mb-4 max-w-xs">
        <Selecao rotulo="Status" value={filtro} onChange={(ev) => setFiltro(ev.target.value as StatusOperacao | 'todas')}>
          <option value="todas">Todas</option>
          {Object.entries(ROTULO_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selecao>
      </div>
      {visoes.length === 0 ? (
        <Vazio icone="operacao" titulo="Nenhuma operação" acao={<button type="button" className="btn-primario" onClick={() => setNova(true)}>Criar operação</button>} />
      ) : (
        <Lista
          rotulo="Operações"
          itens={visoes}
          chave={(v) => v.operacao.id}
          aoAbrir={(v) => navegar(`/operacoes/${v.operacao.id}`)}
          ordemInicial={{ chave: 'nome' }}
          colunas={[
            { chave: 'nome', titulo: 'Operação', render: (v) => <span className="font-medium">{v.operacao.nome}</span>, ordenar: (v) => v.operacao.nome },
            { chave: 'status', titulo: 'Status', render: (v) => <SeloStatus status={v.operacao.status} />, ordenar: (v) => v.operacao.status, classe: 'w-[110px]' },
            { chave: 'receita', titulo: 'Receita acum.', render: (v) => <Valor v={v.resumo.receitaAcum} modo="neutro" />, ordenar: (v) => v.resumo.receitaAcum, direita: true, classe: 'w-[150px]' },
            { chave: 'roi', titulo: 'ROI acum.', render: (v) => <span className={`num ${v.resumo.roiAcum !== null && v.resumo.roiAcum < 0 ? 'text-neg' : ''}`}>{pct(v.resumo.roiAcum)}</span>, ordenar: (v) => v.resumo.roiAcum ?? -Infinity, direita: true, classe: 'w-[110px]' },
            { chave: 'saude', titulo: 'Saúde', render: (v) => <SelosSaude alertas={v.alertas} vazio={v.resumo.diasOperados === 0} />, classe: 'w-[220px] whitespace-normal' },
          ]}
          cartao={(v) => (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate font-semibold">{v.operacao.nome}</span><SeloStatus status={v.operacao.status} /></div>
              <div className="grid grid-cols-2 gap-2 text-xs text-fraco">
                <span>Receita acum.<br /><Valor v={v.resumo.receitaAcum} modo="neutro" className="text-sm text-texto" /></span>
                <span>ROI acum.<br /><span className={`num text-sm ${v.resumo.roiAcum !== null && v.resumo.roiAcum < 0 ? 'text-neg' : 'text-texto'}`}>{pct(v.resumo.roiAcum)}</span></span>
              </div>
              <SelosSaude alertas={v.alertas} vazio={v.resumo.diasOperados === 0} />
            </div>
          )}
        />
      )}
      {nova && <DialogoOperacao aoFechar={() => setNova(false)} aoCriar={(id) => navegar(`/operacoes/${id}`)} />}
    </Pagina>
  );
}

export function DialogoOperacao({ operacao, aoFechar, aoCriar }: { operacao?: Operacao; aoFechar: () => void; aoCriar?: (id: string) => void }) {
  const [nome, setNome] = useState(operacao?.nome ?? '');
  const [cliente, setCliente] = useState(operacao?.cliente ?? '');
  const [nicho, setNicho] = useState(operacao?.nicho ?? 'hot');
  const [inicio, setInicio] = useState(operacao?.dataInicio ?? hojeISO());
  const [fim, setFim] = useState(operacao?.dataFim ?? '');
  const [meta, setMeta] = useState(paraCampo(operacao?.metaDiaria));
  const [status, setStatus] = useState<StatusOperacao>(operacao?.status ?? 'ativa');
  const [obs, setObs] = useState(operacao?.observacao ?? '');
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const d = { nome, cliente, nicho, dataInicio: inicio, dataFim: fim || undefined, metaDiaria: meta.trim() ? lerValor(meta) : undefined, status, observacao: obs };
    let novoId = '';
    const ok = executar((est, ctx) => {
      if (operacao) return editarOperacao(est, { ...d, id: operacao.id });
      const r = criarOperacao(est, d, ctx);
      novoId = r.operacoes[r.operacoes.length - 1]!.id;
      return r;
    }, operacao ? 'Operação atualizada.' : 'Operação criada.');
    if (ok) {
      aoFechar();
      if (novoId) aoCriar?.(novoId);
    }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={operacao ? 'Editar operação' : 'Nova operação'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-op" className="btn-primario">Salvar</button></>}>
      <form id="f-op" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus required maxLength={80} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Cliente" value={cliente} onChange={(ev) => setCliente(ev.target.value)} maxLength={80} />
          <Campo rotulo="Nicho" value={nicho} onChange={(ev) => setNicho(ev.target.value)} maxLength={80} />
          <Campo rotulo="Início" type="date" value={inicio} onChange={(ev) => setInicio(ev.target.value)} required />
          <Campo rotulo="Fim (opcional)" type="date" value={fim} onChange={(ev) => setFim(ev.target.value)} />
          <CampoValor rotulo="Meta diária de receita (opcional)" value={meta} onChange={(ev) => setMeta(ev.target.value)} />
          <Selecao rotulo="Status" value={status} onChange={(ev) => setStatus(ev.target.value as StatusOperacao)}>
            {Object.entries(ROTULO_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selecao>
        </div>
        <AreaTexto rotulo="Observação" value={obs} onChange={(ev) => setObs(ev.target.value)} maxLength={1000} />
      </form>
    </Modal>
  );
}
