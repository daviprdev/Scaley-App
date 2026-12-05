import { useEffect, useRef, useState, type FormEvent } from 'react';
import { estadoArmazenamento, pedirArmazenamentoPersistente, rodandoComoApp, type EstadoArmazenamento } from '@/lib/armazenamento';
import type { Estado } from '@/types/domain';
import { atualizarConfig } from '@/domain/config';
import { mesclarEstados, prepararSubstituicao } from '@/domain/backup';
import { ErroDominio } from '@/domain/base';
import { abrirBackup, BUCKET_REMOTO, baixarRemoto, enviarRemoto, ErroBackup, gerarBackup, senhaBackupValida } from '@/lib/backup';
import { baixarArquivo } from '@/lib/arquivo';
import { validarEsquema } from '@/lib/schema/estado';
import { dataHora } from '@/lib/format';
import { executar, useApp, useEstado } from '@/store/app';
import { hojeISO } from '@/store/ctx';
import { toast } from '@/store/toasts';
import { diasDesdeBackup } from '@/store/visoes';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Campo, Opcoes } from '@/components/ui/Campo';
import { Icone } from '@/components/ui/Icone';
import { confirmar } from '@/components/ui/confirmacao';

type Modo = 'mesclar' | 'substituir';

/**
 * Valida o backup decifrado (esquema + integridade) e só então aplica.
 * Até aqui, o estado em memória continua intacto.
 */
async function aplicarImportacao(bruto: unknown, modo: Modo): Promise<void> {
  const v = validarEsquema(bruto);
  if (!v.ok) throw new ErroBackup(`Backup com formato inválido: ${v.erros.slice(0, 3).join('; ')}`);
  const atual = useApp.getState().estado!;
  let novo: Estado;
  let descartados = 0;
  try {
    if (modo === 'substituir') {
      novo = prepararSubstituicao({ ...v.estado, config: { ...v.estado.config, ultimoBackupEm: atual.config.ultimoBackupEm } });
    } else {
      const r = mesclarEstados(atual, v.estado);
      novo = r.estado;
      descartados = r.descartados;
    }
  } catch (err) {
    if (err instanceof ErroDominio) throw new ErroBackup(err.message);
    throw err;
  }
  if (modo === 'substituir') {
    const ok = await confirmar({ titulo: 'Substituir todos os dados?', texto: 'O backup é válido. Tudo o que está no app agora será trocado pelo conteúdo do backup.', perigo: true, confirmar: 'Substituir' });
    if (!ok) return;
  }
  useApp.getState().substituir(novo);
  toast(modo === 'substituir' ? 'Backup restaurado.' : `Backup mesclado.${descartados ? ` ${descartados} dia(s) em conflito ignorado(s).` : ''}`);
}

export default function Backup() {
  const e = useEstado();
  const dias = diasDesdeBackup(e, hojeISO());
  const marcarBackup = () => executar((est, ctx) => atualizarConfig(est, { ultimoBackupEm: ctx.agora }));

  return (
    <Pagina titulo="Backup" subtitulo={e.config.ultimoBackupEm ? `Último backup: ${dataHora(e.config.ultimoBackupEm)} (${dias} dia(s))` : 'Nenhum backup feito ainda.'}>
      <StatusArmazenamento />
      <p className="cartao mt-3 p-3 text-sm">
        O backup é o estado inteiro cifrado com uma <strong>senha própria</strong> (diferente do PIN, mínimo 8 caracteres). Sem essa senha, o arquivo não abre — nem aqui, nem em lugar nenhum.
      </p>
      <Exportar aoConcluir={marcarBackup} />
      <Importar />
      <Remoto aoEnviar={marcarBackup} />
    </Pagina>
  );
}

function Exportar({ aoConcluir }: { aoConcluir: () => void }) {
  const e = useEstado();
  const [senha, setSenha] = useState('');
  const [conf, setConf] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function exportar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    if (!senhaBackupValida(senha)) return setErro('Use ao menos 8 caracteres.');
    if (senha !== conf) return setErro('As senhas não conferem.');
    setOcupado(true);
    try {
      const txt = await gerarBackup(e, senha);
      baixarArquivo(`painel-backup-${hojeISO()}.json`, txt, 'application/json');
      aoConcluir();
      toast('Backup cifrado baixado.');
      setSenha(''); setConf('');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao gerar backup.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Secao titulo="Exportar (arquivo local)">
      <form className="cartao flex flex-col gap-4 p-4" onSubmit={exportar} noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Senha do backup" type="password" autoComplete="new-password" value={senha} onChange={(ev) => setSenha(ev.target.value)} />
          <Campo rotulo="Repita a senha" type="password" autoComplete="new-password" value={conf} onChange={(ev) => setConf(ev.target.value)} />
        </div>
        {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
        <div><button type="submit" className="btn-primario" disabled={ocupado}><Icone nome="backup" tamanho={18} /> {ocupado ? 'Cifrando…' : 'Baixar backup cifrado'}</button></div>
      </form>
    </Secao>
  );
}

function Importar() {
  const arquivo = useRef<HTMLInputElement>(null);
  const [senha, setSenha] = useState('');
  const [modo, setModo] = useState<Modo>('mesclar');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function importar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    const f = arquivo.current?.files?.[0];
    if (!f) return setErro('Escolha o arquivo de backup.');
    if (f.size > 50 * 1024 * 1024) return setErro('Arquivo grande demais.');
    setOcupado(true);
    try {
      const bruto = await abrirBackup(await f.text(), senha);
      await aplicarImportacao(bruto, modo);
      setSenha('');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao importar.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Secao titulo="Importar">
      <form className="cartao flex flex-col gap-4 p-4" onSubmit={importar} noValidate>
        <div>
          <label htmlFor="arq-backup" className="rotulo">Arquivo de backup (.json)</label>
          <input id="arq-backup" ref={arquivo} type="file" accept="application/json,.json" className="campo py-2 text-sm" />
        </div>
        <Campo rotulo="Senha do backup" type="password" autoComplete="off" value={senha} onChange={(ev) => setSenha(ev.target.value)} />
        <Opcoes rotulo="Como aplicar" valor={modo} aoMudar={setModo} opcoes={[{ valor: 'mesclar', rotulo: 'Mesclar' }, { valor: 'substituir', rotulo: 'Substituir tudo' }]} />
        <p className="text-xs text-fraco">
          {modo === 'mesclar' ? 'Mesclar adiciona o que não existe (por id) e mantém o que já está aqui. Dias que colidem na mesma operação e data são ignorados.' : 'Substituir troca todos os dados pelo backup (config incluída). O PIN deste aparelho continua o mesmo.'} O esquema é validado antes; se falhar, nada muda.
        </p>
        {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
        <div><button type="submit" className="btn-primario" disabled={ocupado}>{ocupado ? 'Verificando…' : 'Importar'}</button></div>
      </form>
    </Secao>
  );
}

function Remoto({ aoEnviar }: { aoEnviar: () => void }) {
  const e = useEstado();
  const [url, setUrl] = useState(e.config.supabaseUrl ?? '');
  const [chave, setChave] = useState(e.config.supabaseAnonKey ?? '');
  const [senha, setSenha] = useState('');
  const [modo, setModo] = useState<Modo>('mesclar');
  const [ocupado, setOcupado] = useState<null | 'enviar' | 'baixar'>(null);
  const [erro, setErro] = useState<string | null>(null);
  const configurado = !!e.config.supabaseUrl && !!e.config.supabaseAnonKey;

  async function rodar(tipo: 'enviar' | 'baixar') {
    setErro(null);
    if (!senhaBackupValida(senha)) return setErro('Informe a senha do backup (8+ caracteres).');
    setOcupado(tipo);
    try {
      if (tipo === 'enviar') {
        await enviarRemoto(e.config.supabaseUrl!, e.config.supabaseAnonKey!, await gerarBackup(e, senha));
        aoEnviar();
        toast('Backup cifrado enviado ao Supabase.');
      } else {
        const bruto = await abrirBackup(await baixarRemoto(e.config.supabaseUrl!, e.config.supabaseAnonKey!), senha);
        await aplicarImportacao(bruto, modo);
      }
    } catch (err) {
      setErro(err instanceof TypeError ? 'Sem conexão ou URL bloqueada.' : err instanceof Error ? err.message : 'Falha no backup remoto.');
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Secao titulo="Backup remoto (opcional, Supabase Storage)">
      <div className="cartao flex flex-col gap-4 p-4">
        <p className="text-sm text-fraco">
          Usa o <strong>seu</strong> projeto Supabase. Só o blob já cifrado sai do aparelho — o Supabase nunca vê os dados. Crie um bucket privado chamado <code className="num">{BUCKET_REMOTO}</code> com políticas de insert/update/select para a chave anon. Esta é a única conexão externa do app.
        </p>
        <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(ev) => { ev.preventDefault(); executar((est) => atualizarConfig(est, { supabaseUrl: url, supabaseAnonKey: chave }), 'Dados do Supabase salvos (cifrados no cofre).'); }}>
          <Campo rotulo="URL do projeto" type="url" inputMode="url" placeholder="https://xxxx.supabase.co" value={url} onChange={(ev) => setUrl(ev.target.value)} autoComplete="off" />
          <Campo rotulo="Anon key" type="password" value={chave} onChange={(ev) => setChave(ev.target.value)} autoComplete="off" />
          <div className="sm:col-span-2"><button type="submit" className="btn-secundario">Salvar conexão</button></div>
        </form>
        {configurado && (
          <>
            <Campo rotulo="Senha do backup" type="password" autoComplete="off" value={senha} onChange={(ev) => setSenha(ev.target.value)} />
            <Opcoes rotulo="Ao restaurar" valor={modo} aoMudar={setModo} opcoes={[{ valor: 'mesclar', rotulo: 'Mesclar' }, { valor: 'substituir', rotulo: 'Substituir tudo' }]} />
            {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primario" disabled={!!ocupado} onClick={() => void rodar('enviar')}>{ocupado === 'enviar' ? 'Enviando…' : 'Enviar backup'}</button>
              <button type="button" className="btn-secundario" disabled={!!ocupado} onClick={() => void rodar('baixar')}>{ocupado === 'baixar' ? 'Baixando…' : 'Restaurar do remoto'}</button>
            </div>
          </>
        )}
      </div>
    </Secao>
  );
}

/** Onde os dados ficam e se o navegador pode apagá-los. */
function StatusArmazenamento() {
  const [st, setSt] = useState<EstadoArmazenamento | null>(null);
  const atualizar = () => void estadoArmazenamento().then(setSt);
  useEffect(atualizar, []);
  const app = rodandoComoApp();
  const mb = (b: number | null) => (b === null ? '—' : `${(b / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`);
  return (
    <section className="cartao p-4 text-sm" aria-label="Armazenamento">
      <p className="font-semibold">Onde ficam seus dados</p>
      <p className="mt-1 text-fraco">
        Só neste aparelho, num banco local (IndexedDB) cifrado com AES-256. O site na internet só entrega o app: não existe cópia em servidor. Cada aparelho tem o próprio cofre.
      </p>
      <ul className="mt-3 flex flex-col gap-1">
        <li className="flex items-center gap-2">
          <Icone nome={st?.persistente ? 'ok' : 'alerta'} tamanho={16} className={st?.persistente ? '' : 'text-alerta'} />
          {st === null ? 'Verificando…' : st.persistente ? 'Armazenamento protegido: o navegador não apaga os dados sozinho.' : 'Armazenamento não protegido: o navegador pode limpar os dados se faltar espaço.'}
        </li>
        <li className="flex items-center gap-2">
          <Icone nome={app ? 'ok' : 'info'} tamanho={16} className={app ? '' : 'text-alerta'} />
          {app ? 'Aberto como app instalado.' : 'Aberto no navegador. Instale (menu → "Adicionar à tela inicial"): no iPhone, sites não instalados podem perder os dados após dias sem uso.'}
        </li>
        {st?.usadoBytes !== null && st?.usadoBytes !== undefined && <li className="text-fraco">Espaço usado: <span className="num">{mb(st.usadoBytes)}</span></li>}
      </ul>
      {st && st.suportado && !st.persistente && (
        <button type="button" className="btn-secundario mt-3" onClick={() => void pedirArmazenamentoPersistente().then(atualizar)}>Proteger armazenamento</button>
      )}
    </section>
  );
}
