import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Tema } from '@/types/domain';
import { atualizarConfig } from '@/domain/config';
import { apagarCofre } from '@/lib/crypto/vault';
import { lerValor, paraCampo } from '@/lib/format';
import { executar, useEstado } from '@/store/app';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Campo, CampoValor, Opcoes, Selecao } from '@/components/ui/Campo';
import { Modal } from '@/components/ui/Modal';
import { Icone } from '@/components/ui/Icone';

const TEMPOS = [30, 60, 120, 300, 600, 1800, 3600];
const rotuloTempo = (s: number) => (s < 60 ? `${s} segundos` : s < 3600 ? `${s / 60} minuto${s > 60 ? 's' : ''}` : '1 hora');

export default function Configuracoes() {
  const e = useEstado();
  const c = e.config;
  const [cotacao, setCotacao] = useState(paraCampo(c.cotacaoUsdt || undefined));
  const [meta, setMeta] = useState(paraCampo(c.metaGlobal ?? undefined));
  const [apagar, setApagar] = useState(false);

  return (
    <Pagina titulo="Configurações">
      <div className="cartao flex flex-col gap-5 p-4">
        <Opcoes<Tema> rotulo="Tema" valor={c.tema} aoMudar={(tema) => executar((est) => atualizarConfig(est, { tema }))} opcoes={[{ valor: 'escuro', rotulo: <><Icone nome="lua" tamanho={16} /> Escuro</> }, { valor: 'claro', rotulo: <><Icone nome="sol" tamanho={16} /> Claro</> }]} />
        <form className="flex flex-wrap items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); executar((est) => atualizarConfig(est, { cotacaoUsdt: cotacao.trim() ? lerValor(cotacao) : 0 }), 'Cotação salva.'); }}>
          <CampoValor rotulo="Cotação USDT → BRL (manual)" className="min-w-[12rem] flex-1" value={cotacao} onChange={(ev) => setCotacao(ev.target.value)} dica="Usada só para mostrar a equivalência estimada. Nunca soma com BRL. Sem API de câmbio." />
          <button type="submit" className="btn-secundario">Salvar</button>
        </form>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); executar((est) => atualizarConfig(est, { metaGlobal: meta.trim() ? lerValor(meta) : null }), 'Meta salva.'); }}>
          <CampoValor rotulo="Meta de receita diária (consolidado)" className="min-w-[12rem] flex-1" value={meta} onChange={(ev) => setMeta(ev.target.value)} dica="Deixe vazio para não usar." />
          <button type="submit" className="btn-secundario">Salvar</button>
        </form>
        <Selecao rotulo="Bloquear após inatividade" value={String(c.bloqueioSegundos)} onChange={(ev) => executar((est) => atualizarConfig(est, { bloqueioSegundos: Number(ev.target.value) }), 'Tempo de bloqueio salvo.')} dica="Também bloqueia ao ir para segundo plano e 30 s após a janela perder o foco (os valores ficam mascarados na hora).">
          {TEMPOS.map((s) => <option key={s} value={s}>{rotuloTempo(s)}</option>)}
        </Selecao>
        <Campo rotulo="Moeda principal" value="BRL (reais)" readOnly disabled dica="Contas em USDT ficam sempre em linha separada." />
      </div>

      <Secao titulo="Atalhos">
        <ul className="cartao divide-y divide-borda text-sm">
          <li><Link to="/categorias" className="flex min-h-toque items-center justify-between px-3">Categorias <Icone nome="avancar" tamanho={16} /></Link></li>
          <li><Link to="/backup" className="flex min-h-toque items-center justify-between px-3">Backup local e remoto <Icone nome="avancar" tamanho={16} /></Link></li>
          <li><Link to="/perfil" className="flex min-h-toque items-center justify-between px-3">Perfil e troca de PIN <Icone nome="avancar" tamanho={16} /></Link></li>
        </ul>
      </Secao>

      <Secao titulo="Zona de perigo">
        <div className="cartao p-4">
          <p className="text-sm">Apaga o cofre deste aparelho. Sem backup, os dados se perdem para sempre.</p>
          <button type="button" className="btn-perigo mt-3" onClick={() => setApagar(true)}><Icone nome="lixo" tamanho={18} /> Apagar tudo</button>
        </div>
      </Secao>
      {apagar && <DialogoApagar aoFechar={() => setApagar(false)} />}
    </Pagina>
  );
}

function DialogoApagar({ aoFechar }: { aoFechar: () => void }) {
  const [texto, setTexto] = useState('');
  const ok = texto.trim().toUpperCase() === 'APAGAR';
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Apagar tudo?" rodape={<><button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button><button type="button" className="btn-perigo" disabled={!ok} onClick={async () => { await apagarCofre(); location.replace('/'); }}>Apagar definitivamente</button></>}>
      <p className="text-sm">Isso remove o cofre cifrado deste aparelho. Não há como desfazer. Digite <strong>APAGAR</strong> para confirmar.</p>
      <Campo rotulo="Confirmação" className="mt-3" value={texto} onChange={(ev) => setTexto(ev.target.value)} autoComplete="off" />
    </Modal>
  );
}
