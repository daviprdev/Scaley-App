import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Tema } from '@/types/domain';
import { atualizarConfig, NOTIFICACOES_PADRAO } from '@/domain/config';
import type { ConfigNotificacoes } from '@/types/domain';
import { notificar, pedirPermissao, permissaoAtual } from '@/lib/notificacoes';
import { toast } from '@/store/toasts';
import { VERSAO_APP } from '@/store/atualizacao';
import { apagarCofre } from '@/lib/crypto/vault';
import { zerarDados } from '@/domain/seed';
import { useNavigate } from 'react-router-dom';
import { vincularConta, sincronizarAgora, desvincularConta } from '@/store/sync';
import { usuarioSyncValido } from '@/lib/sync';
import { dataHora } from '@/lib/format';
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
  const [zerar, setZerar] = useState(false);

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

      <Notificacoes />

      <Secao titulo="Atalhos">
        <ul className="cartao divide-y divide-borda text-sm">
          <li><Link to="/categorias" className="flex min-h-toque items-center justify-between px-3">Categorias <Icone nome="avancar" tamanho={16} /></Link></li>
          <li><Link to="/backup" className="flex min-h-toque items-center justify-between px-3">Backup local e remoto <Icone nome="avancar" tamanho={16} /></Link></li>
          <li><Link to="/perfil" className="flex min-h-toque items-center justify-between px-3">Perfil e troca de PIN <Icone nome="avancar" tamanho={16} /></Link></li>
        </ul>
      </Secao>

      <Secao titulo="Conta (sincronização entre aparelhos)">
        <SyncConta />
      </Secao>

      <Secao titulo="Sobre">
        <p className="cartao p-4 text-sm">Versão do app: <span className="num">{VERSAO_APP}</span>. O app procura atualização ao abrir e a cada 30 minutos.</p>
      </Secao>

      <Secao titulo="Zona de perigo">
        <div className="cartao flex flex-col gap-4 p-4">
          <div>
            <p className="text-sm font-semibold">Zerar dados</p>
            <p className="text-sm text-fraco">Apaga bancos, cartões, lançamentos, operações, insumos e assinaturas. Mantém PIN, perfil, categorias-base e preferências. Bom para começar do zero depois de testar.</p>
            <button type="button" className="btn-secundario mt-2 text-neg" onClick={() => setZerar(true)}><Icone nome="ajuste" tamanho={18} /> Zerar dados</button>
          </div>
          <div className="border-t border-borda pt-4">
            <p className="text-sm font-semibold">Apagar tudo</p>
            <p className="text-sm text-fraco">Apaga o cofre inteiro deste aparelho, inclusive o PIN. Sem backup, os dados se perdem para sempre.</p>
            <button type="button" className="btn-perigo mt-2" onClick={() => setApagar(true)}><Icone nome="lixo" tamanho={18} /> Apagar tudo</button>
          </div>
        </div>
      </Secao>
      {apagar && <DialogoApagar aoFechar={() => setApagar(false)} />}
      {zerar && <DialogoZerar aoFechar={() => setZerar(false)} />}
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

function Interruptor({ rotulo, dica, marcado, aoMudar, desabilitado }: { rotulo: string; dica?: string; marcado: boolean; aoMudar: (v: boolean) => void; desabilitado?: boolean }) {
  return (
    <label className={`flex min-h-toque items-start gap-3 text-sm ${desabilitado ? 'opacity-60' : ''}`}>
      <input type="checkbox" role="switch" className="mt-0.5 h-5 w-5 shrink-0" checked={marcado} disabled={desabilitado} onChange={(ev) => aoMudar(ev.target.checked)} />
      <span>
        <span className="font-medium">{rotulo}</span>
        {dica && <span className="block text-xs text-fraco">{dica}</span>}
      </span>
    </label>
  );
}

/** Notificações locais: resumo do dia e alertas de gasto. */
function Notificacoes() {
  const e = useEstado();
  const n: ConfigNotificacoes = { ...NOTIFICACOES_PADRAO, ...e.config.notificacoes };
  const [permissao, setPermissao] = useState(permissaoAtual());
  const [limDia, setLimDia] = useState(paraCampo(n.limiteGastoDia ?? undefined));
  const [limMes, setLimMes] = useState(paraCampo(n.limiteGastoMes ?? undefined));
  const salvar = (p: Partial<ConfigNotificacoes>, msg?: string) => executar((est) => atualizarConfig(est, { notificacoes: { ...NOTIFICACOES_PADRAO, ...est.config.notificacoes, ...p } }), msg);

  async function ativar(v: boolean) {
    if (v) {
      const p = await pedirPermissao();
      setPermissao(p);
      if (p === 'indisponivel') toast('Este navegador não suporta notificações. Os alertas aparecem só dentro do app.', 'alerta');
      else if (p === 'denied') toast('Notificações bloqueadas no navegador. Libere nas configurações do site/app.', 'alerta');
    }
    salvar({ ativas: v }, v ? 'Notificações ativadas.' : 'Notificações desativadas.');
  }

  return (
    <Secao titulo="Notificações e alertas">
      <div className="cartao flex flex-col gap-4 p-4">
        <p className="rounded-raio bg-surface2 p-3 text-xs text-fraco">
          Como seus dados ficam cifrados só neste aparelho (sem servidor), as notificações são geradas pelo próprio app: elas aparecem com o app aberto e desbloqueado, ou assim que você desbloquear depois do horário. Com o app fechado não há como o celular saber seus valores.
        </p>
        <Interruptor rotulo="Notificações do sistema" dica={permissao === 'denied' ? 'Bloqueadas no navegador: libere nas permissões do site.' : permissao === 'indisponivel' ? 'Não suportadas neste navegador; os alertas aparecem dentro do app.' : 'Mostra os avisos na central de notificações do celular/computador.'} marcado={n.ativas} aoMudar={(v) => void ativar(v)} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Interruptor rotulo="Resumo do dia" dica="Quanto ganhou, gastou e lucrou hoje." marcado={n.resumoDiario} aoMudar={(v) => salvar({ resumoDiario: v })} />
          <Campo rotulo="Horário do resumo" type="time" value={n.horaResumo} onChange={(ev) => ev.target.value && salvar({ horaResumo: ev.target.value })} disabled={!n.resumoDiario} numerico />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <form className="flex items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); salvar({ limiteGastoDia: limDia.trim() ? lerValor(limDia) : null }, 'Limite diário salvo.'); }}>
            <CampoValor rotulo="Limite de gasto por dia (R$)" className="flex-1" value={limDia} onChange={(ev) => setLimDia(ev.target.value)} dica="Vazio = sem limite." />
            <button type="submit" className="btn-secundario mb-5">Salvar</button>
          </form>
          <form className="flex items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); salvar({ limiteGastoMes: limMes.trim() ? lerValor(limMes) : null }, 'Limite mensal salvo.'); }}>
            <CampoValor rotulo="Limite de gasto por mês (R$)" className="flex-1" value={limMes} onChange={(ev) => setLimMes(ev.target.value)} dica="Vazio = sem limite." />
            <button type="submit" className="btn-secundario mb-5">Salvar</button>
          </form>
        </div>
        <Interruptor rotulo="Avisar quando estiver gastando muito" dica="Quando o gasto do dia passar do dobro da sua média dos últimos 30 dias." marcado={n.alertaAcimaMedia} aoMudar={(v) => salvar({ alertaAcimaMedia: v })} />
        <Interruptor rotulo="Avisar quando estourar o teto de uma categoria" marcado={n.alertaTeto} aoMudar={(v) => salvar({ alertaTeto: v })} />
        <Interruptor rotulo="Mostrar valores nas notificações" dica="Desligue se não quiser valores aparecendo na tela bloqueada do celular." marcado={n.mostrarValores} aoMudar={(v) => salvar({ mostrarValores: v })} />
        <div>
          <button type="button" className="btn-secundario" disabled={!n.ativas || permissao !== 'granted'} onClick={async () => { const ok = await notificar('Painel Financeiro', 'Notificações funcionando.', 'teste'); toast(ok ? 'Notificação de teste enviada.' : 'Não foi possível notificar.', ok ? 'sucesso' : 'alerta'); }}>
            Testar notificação
          </button>
        </div>
      </div>
    </Secao>
  );
}

function DialogoZerar({ aoFechar }: { aoFechar: () => void }) {
  const [texto, setTexto] = useState('');
  const navegar = useNavigate();
  const ok = texto.trim().toUpperCase() === 'ZERAR';
  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo="Zerar dados?"
      rodape={
        <>
          <button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="btn-perigo" disabled={!ok} onClick={() => { if (executar((est, ctx) => zerarDados(est, ctx), 'Dados zerados. Comece cadastrando seus bancos.')) { aoFechar(); navegar('/bancos'); } }}>Zerar</button>
        </>
      }
    >
      <p className="text-sm">Todos os bancos, cartões, lançamentos, operações, insumos, assinaturas e simulações serão apagados. Se quiser guardar uma cópia antes, faça um backup. Digite <strong>ZERAR</strong> para confirmar.</p>
      <Campo rotulo="Confirmação" className="mt-3" value={texto} onChange={(ev) => setTexto(ev.target.value)} autoComplete="off" />
    </Modal>
  );
}

/** Conta de sincronização: os dados sobem cifrados para o Supabase e baixam em qualquer aparelho. */
function SyncConta() {
  const e = useEstado();
  const sync = e.config.sync;
  const [usuario, setUsuario] = useState(sync?.usuario ?? '');
  const [senha, setSenha] = useState('');
  const [conf, setConf] = useState('');
  const [modo, setModo] = useState<'mesclar' | 'substituir'>('mesclar');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function vincular(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    if (!usuarioSyncValido(usuario)) return setErro('Informe um usuário/e-mail sem espaços (ex.: seu e-mail).');
    if (senha.length < 8) return setErro('A senha da conta precisa ter ao menos 8 caracteres.');
    if (senha !== conf) return setErro('As senhas não conferem.');
    setOcupado(true);
    try {
      const msg = await vincularConta(usuario.trim(), senha, modo);
      toast(msg, 'sucesso');
      setSenha(''); setConf('');
    } catch (err) {
      setErro(err instanceof TypeError ? 'Sem conexão ou URL bloqueada.' : err instanceof Error ? err.message : 'Falha ao vincular a conta.');
    } finally {
      setOcupado(false);
    }
  }

  if (sync) {
    return (
      <div className="cartao flex flex-col gap-3 p-4 text-sm">
        <p>
          Conta: <strong>{sync.usuario}</strong>
          {sync.ultimaSync && <> · Última sincronização: {dataHora(sync.ultimaSync)}</>}
        </p>
        <p className="text-fraco">Os dados sobem cifrados com a senha da conta e baixam em qualquer aparelho que entrar nela. O servidor nunca vê seus valores.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primario" disabled={ocupado} onClick={async () => { setOcupado(true); const msg = await sincronizarAgora(); setOcupado(false); if (msg) toast(msg, 'info'); else toast('Sincronizado.', 'sucesso'); }}>Sincronizar agora</button>
          <button type="button" className="btn-secundario text-neg" onClick={() => { desvincularConta(); toast('Conta desvinculada deste aparelho. Os dados locais continuam aqui.', 'info'); }}>Desvincular conta</button>
        </div>
      </div>
    );
  }

  return (
    <form className="cartao flex flex-col gap-4 p-4" onSubmit={vincular} noValidate>
      <p className="text-sm text-fraco">
        Sua conta guarda tudo o que você lançar e abre em qualquer dispositivo (celular e PC). Os dados são cifrados: a senha da conta é o que os protege — sem ela, ninguém (nem o servidor) consegue ler.
      </p>
      <Campo rotulo="Usuário ou e-mail da conta" value={usuario} onChange={(ev) => setUsuario(ev.target.value)} autoComplete="username" dica="Em outro aparelho, use o mesmo usuário e senha. Escolha um usuário só seu — os dados dele ficam separados dos demais." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo rotulo="Senha da conta (8+ caracteres)" type="password" autoComplete="new-password" value={senha} onChange={(ev) => setSenha(ev.target.value)} />
        <Campo rotulo="Repita a senha" type="password" autoComplete="new-password" value={conf} onChange={(ev) => setConf(ev.target.value)} />
      </div>
      <Opcoes rotulo="Se já existir dados nesta conta" valor={modo} aoMudar={setModo} opcoes={[{ valor: 'mesclar', rotulo: 'Mesclar com o que está aqui' }, { valor: 'substituir', rotulo: 'Trazer os dados da conta (descartar os daqui)' }]} />
      {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
      <div><button type="submit" className="btn-primario" disabled={ocupado}>{ocupado ? 'Vinculando…' : 'Criar conta / entrar'}</button></div>
    </form>
  );
}
