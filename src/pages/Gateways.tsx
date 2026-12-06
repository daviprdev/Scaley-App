import { useState, type FormEvent } from 'react';
import type { Gateway } from '@/types/domain';
import { definirGatewayAtivo, editarGateway, excluirGateway, resumoTodosGateways, criarGateway, type DadosGateway } from '@/domain/gateways';
import { lerValor, paraCampo, moeda } from '@/lib/format';
import { executar, useEstado } from '@/store/app';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Modal } from '@/components/ui/Modal';
import { Campo, CampoValor, AreaTexto } from '@/components/ui/Campo';
import { Lista } from '@/components/ui/Lista';
import { Valor } from '@/components/ui/Valor';
import { Selo } from '@/components/ui/Selo';
import { Vazio } from '@/components/ui/Vazio';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';

export default function Gateways() {
  const e = useEstado();
  const [editar, setEditar] = useState<Gateway | 'novo' | null>(null);
  const resumos = resumoTodosGateways(e);

  async function excluir(g: Gateway) {
    if (!(await confirmar({ titulo: `Excluir ${g.nome}?`, texto: 'Só gateways sem lançamentos podem ser excluídos. Os demais podem ser desativados.', perigo: true, confirmar: 'Excluir' }))) return;
    executar((est) => excluirGateway(est, g.id), 'Gateway excluído.');
  }

  return (
    <Pagina titulo="Gateways" subtitulo="Por onde a receita entra e quanto ainda está a sacar." acoes={<button type="button" className="btn-primario" onClick={() => setEditar('novo')}><Icone nome="adicionar" tamanho={18} /> Novo</button>}>
      {e.gateways.length === 0 ? (
        <Vazio icone="cartao" titulo="Nenhum gateway cadastrado" acao={<button type="button" className="btn-primario" onClick={() => setEditar('novo')}>Cadastrar gateway</button>} />
      ) : (
        <Lista
          rotulo="Gateways"
          itens={e.gateways}
          chave={(g) => g.id}
          ordemInicial={{ chave: 'nome' }}
          colunas={[
            { chave: 'nome', titulo: 'Gateway', render: (g) => <span className="flex items-center gap-2">{g.nome}{!g.ativo && <Selo>Inativo</Selo>}</span>, ordenar: (g) => g.nome },
            { chave: 'taxa', titulo: 'Taxa', render: (g) => (g.taxa ? <span className="num">{(g.taxa * 100).toLocaleString('pt-BR')}%</span> : '—'), ordenar: (g) => g.taxa ?? 0 },
            { chave: 'recebido', titulo: 'Recebido', render: (g) => { const r = resumos.find((x) => x.gateway.id === g.id); return <Valor v={r?.recebido ?? 0} modo="neutro" />; }, ordenar: (g) => resumos.find((x) => x.gateway.id === g.id)?.recebido ?? 0, direita: true },
            { chave: 'aSacar', titulo: 'A sacar', render: (g) => { const r = resumos.find((x) => x.gateway.id === g.id); return <Valor v={r?.aSacar ?? 0} modo={g.ativo ? 'neutro' : 'negativo'} />; }, ordenar: (g) => resumos.find((x) => x.gateway.id === g.id)?.aSacar ?? 0, direita: true },
          ]}
          cartao={(g) => (
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0"><span className="block truncate font-medium">{g.nome}{!g.ativo && ' (inativo)'}</span><span className="text-xs text-fraco">Sacado {moeda(resumos.find((r) => r.gateway.id === g.id)?.sacado ?? 0)}</span></span>
              <span className="flex flex-col items-end text-sm"><Valor v={resumos.find((r) => r.gateway.id === g.id)?.aSacar ?? 0} modo={g.ativo ? 'neutro' : 'negativo'} /><span className="text-xs text-fraco">a sacar</span></span>
            </div>
          )}
          acoes={[
            { rotulo: 'Editar', icone: 'editar', aoClicar: (g) => setEditar(g) },
            { rotulo: 'Desativar', icone: 'fechar', aoClicar: (g) => executar((est) => definirGatewayAtivo(est, g.id, false), 'Gateway desativado.'), oculta: (g) => !g.ativo },
            { rotulo: 'Reativar', icone: 'ok', aoClicar: (g) => executar((est) => definirGatewayAtivo(est, g.id, true), 'Gateway reativado.'), oculta: (g) => g.ativo },
            { rotulo: 'Excluir', icone: 'lixo', perigo: true, aoClicar: (g) => void excluir(g), oculta: (g) => e.transacoes.some((t) => t.gatewayId === g.id) },
          ]}
        />
      )}
      <Secao titulo="Como funciona">
        <p className="cartao p-4 text-sm text-fraco">
          No lançamento de <strong>ganho</strong>, escolha por qual gateway o dinheiro entrou (campo “Gateway” em “Descrição e operação”).
          Para marcar um <strong>saque</strong>, lance um gasto em banco (ou ajuste do saldo da carteira do gateway) marcando o mesmo gateway: ele sai da lista de “a sacar”.
        </p>
      </Secao>
      {editar && <DialogoGateway gateway={editar === 'novo' ? undefined : editar} aoFechar={() => setEditar(null)} />}
    </Pagina>
  );
}

function DialogoGateway({ gateway, aoFechar }: { gateway?: Gateway; aoFechar: () => void }) {
  const [nome, setNome] = useState(gateway?.nome ?? '');
  const [taxa, setTaxa] = useState(gateway?.taxa ? paraCampo(gateway.taxa * 100) : '');
  const [observacao, setObservacao] = useState(gateway?.observacao ?? '');
  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const pctv = taxa.trim() ? lerValor(taxa) / 100 : undefined;
    const d: DadosGateway = { nome, taxa: pctv, observacao };
    if (executar((est, ctx) => (gateway ? editarGateway(est, { ...d, id: gateway.id }) : criarGateway(est, d, ctx)), 'Gateway salvo.')) aoFechar();
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={gateway ? `Editar ${gateway.nome}` : 'Novo gateway'} rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" form="f-gw" className="btn-primario">Salvar</button></>}>
      <form id="f-gw" onSubmit={salvar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus required maxLength={60} dica="Ex.: Cbuuderia, Grovio, PimKut…" />
        <CampoValor rotulo="Taxa (%) opcional" value={taxa} onChange={(ev) => setTaxa(ev.target.value)} dica="Só informativa. Ex.: 15 = 15%." />
        <AreaTexto rotulo="Observação (opcional)" value={observacao} onChange={(ev) => setObservacao(ev.target.value)} rows={2} maxLength={300} />
      </form>
    </Modal>
  );
}
