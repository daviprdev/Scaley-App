/** Criação do cofre (PIN + código de recuperação), desbloqueio e recuperação. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { VERSAO_ESTADO, type Estado } from '@/types/domain';
import { estadoInicial } from '@/domain/seed';
import { recalcular } from '@/domain/derivados';
import { verificarIntegridade } from '@/domain/integridade';
import { pinValido } from '@/lib/crypto/cripto';
import { abrirComPin, apagarCofre, criarCofre, ErroCofre, estadoTentativas, recuperarComCodigo } from '@/lib/crypto/vault';
import { validarEsquema } from '@/lib/schema/estado';
import { useApp } from '@/store/app';
import { ctxAgora } from '@/store/ctx';
import { Icone } from '@/components/ui/Icone';

function Moldura({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} · Painel`;
  }, [titulo]);
  return (
    <main className="pt-seguro pb-seguro flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="cartao w-full max-w-sm p-6">
        <div className="mb-4 flex items-center gap-2 text-fraco">
          <Icone nome="cadeado" />
          <span className="text-sm font-medium">Painel Financeiro · local e cifrado</span>
        </div>
        <h1 className="mb-4 text-xl font-bold">{titulo}</h1>
        {children}
      </div>
    </main>
  );
}

function CampoPin({ rotulo, valor, aoMudar, autoFocus, id }: { rotulo: string; valor: string; aoMudar: (v: string) => void; autoFocus?: boolean; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="rotulo">
        {rotulo}
      </label>
      <input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]*"
        maxLength={6}
        value={valor}
        onChange={(ev) => aoMudar(ev.target.value.replace(/\D/g, '').slice(0, 6))}
        autoFocus={autoFocus}
        className="campo num text-center text-2xl tracking-[0.6em]"
        aria-describedby={`${id}-dica`}
      />
      <p id={`${id}-dica`} className="mt-1 text-xs text-fraco">
        6 dígitos
      </p>
    </div>
  );
}

/** Abre o documento decifrado: valida esquema e integridade antes de aceitar. */
function aceitarDocumento(dados: unknown, chave: CryptoKey) {
  const v = validarEsquema(dados);
  if (!v.ok) {
    useApp.getState().definirFase('erro', `O cofre foi aberto, mas os dados não passaram na validação: ${v.erros.slice(0, 3).join('; ')}`);
    return;
  }
  const problemas = verificarIntegridade(v.estado);
  if (problemas.length) console.warn('Integridade:', problemas);
  useApp.getState().abrir(recalcular(v.estado), chave);
}

function CodigoRecuperacao({ codigo, aoContinuar }: { codigo: string; aoContinuar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const [guardei, setGuardei] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-raio border border-[color:var(--alerta)] p-3 text-sm" role="alert">
        <p className="flex items-center gap-1 font-semibold text-alerta">
          <Icone nome="alerta" tamanho={16} /> Guarde este código agora
        </p>
        <p className="mt-1">
          Ele aparece <strong>uma única vez</strong> e redefine o PIN se você esquecer. Sem o PIN <strong>e</strong> sem este código, os dados são
          <strong> irrecuperáveis</strong> — não existe servidor nem suporte que consiga abrir o cofre.
        </p>
      </div>
      <p className="num num-quebra select-all rounded-raio bg-surface2 p-3 text-center text-lg font-semibold" aria-label="Código de recuperação">
        {codigo}
      </p>
      <button
        type="button"
        className="btn-secundario"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(codigo);
            setCopiado(true);
          } catch {
            setCopiado(false);
          }
        }}
      >
        <Icone nome={copiado ? 'ok' : 'copiar'} tamanho={18} />
        {copiado ? 'Copiado' : 'Copiar código'}
      </button>
      <label className="flex min-h-toque items-center gap-3 text-sm">
        <input type="checkbox" className="h-5 w-5" checked={guardei} onChange={(ev) => setGuardei(ev.target.checked)} />
        Guardei o código em lugar seguro, fora deste aparelho.
      </label>
      <button type="button" className="btn-primario" disabled={!guardei} onClick={aoContinuar}>
        Entrar
      </button>
    </div>
  );
}

export function TelaCriar() {
  const [etapa, setEtapa] = useState<'pin' | 'confirmar' | 'criando' | 'codigo'>('pin');
  const [pin, setPin] = useState('');
  const [conf, setConf] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const sessao = useRef<{ chave: CryptoKey; estado: Estado; codigo: string } | null>(null);

  async function criar() {
    setEtapa('criando');
    try {
      const estado = estadoInicial(ctxAgora());
      const r = await criarCofre(pin, estado, VERSAO_ESTADO);
      sessao.current = { chave: r.chave, estado, codigo: r.codigoRecuperacao };
      setEtapa('codigo');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao criar o cofre.');
      setEtapa('pin');
    }
  }

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    if (etapa === 'pin') {
      if (!pinValido(pin)) return setErro('O PIN precisa ter exatamente 6 dígitos.');
      if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) {
        return setErro('Evite PIN óbvio (repetido ou sequencial).');
      }
      setEtapa('confirmar');
    } else if (etapa === 'confirmar') {
      if (conf !== pin) {
        setConf('');
        return setErro('Os PINs não conferem.');
      }
      void criar();
    }
  }

  if (etapa === 'codigo' && sessao.current) {
    const s = sessao.current;
    return (
      <Moldura titulo="Código de recuperação">
        <CodigoRecuperacao codigo={s.codigo} aoContinuar={() => useApp.getState().abrir(recalcular(s.estado), s.chave)} />
      </Moldura>
    );
  }

  return (
    <Moldura titulo={etapa === 'confirmar' ? 'Confirme o PIN' : 'Crie seu PIN'}>
      <p className="mb-4 text-sm text-fraco">Tudo fica só neste aparelho, cifrado com AES-GCM. O PIN deriva a chave (PBKDF2, 600.000 iterações).</p>
      <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
        {etapa === 'pin' && <CampoPin id="pin-novo" rotulo="Novo PIN" valor={pin} aoMudar={setPin} autoFocus />}
        {etapa === 'confirmar' && <CampoPin id="pin-conf" rotulo="Repita o PIN" valor={conf} aoMudar={setConf} autoFocus />}
        {erro && (
          <p className="text-sm font-medium text-neg" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" className="btn-primario" disabled={etapa === 'criando'}>
          {etapa === 'criando' ? 'Gerando chaves…' : etapa === 'pin' ? 'Continuar' : 'Criar cofre'}
        </button>
        {etapa === 'confirmar' && (
          <button type="button" className="btn-fantasma" onClick={() => (setEtapa('pin'), setPin(''), setConf(''))}>
            Voltar
          </button>
        )}
      </form>
    </Moldura>
  );
}

function useEspera(): [number, (ms: number) => void] {
  const [ate, setAte] = useState(0);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    void estadoTentativas().then((t) => t.esperarMs > 0 && setAte(Date.now() + t.esperarMs));
  }, []);
  useEffect(() => {
    if (ate <= Date.now()) return;
    const i = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(i);
  }, [ate]);
  return [Math.max(0, Math.ceil((ate - agora) / 1000)), (ms: number) => (setAte(Date.now() + ms), setAgora(Date.now()))];
}

export function TelaDesbloquear() {
  const [modo, setModo] = useState<'pin' | 'recuperar' | 'novoCodigo'>('pin');
  const [pin, setPin] = useState('');
  const [codigo, setCodigo] = useState('');
  const [novoPin, setNovoPin] = useState('');
  const [confPin, setConfPin] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [espera, setEspera] = useEspera();
  const [novoCodigo, setNovoCodigo] = useState<{ codigo: string; dados: unknown; chave: CryptoKey } | null>(null);

  async function tentar(fn: () => Promise<void>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ErroCofre) {
        setErro(err.message);
        if (err.esperarMs) setEspera(err.esperarMs);
      } else setErro('Não foi possível abrir o cofre.');
    } finally {
      setOcupado(false);
    }
  }

  const desbloquear = (p: string) =>
    tentar(async () => {
      const s = await abrirComPin(p);
      aceitarDocumento(s.dados, s.chave);
    }).finally(() => setPin(''));

  if (modo === 'novoCodigo' && novoCodigo) {
    return (
      <Moldura titulo="Novo código de recuperação">
        <p className="mb-3 text-sm">PIN redefinido. O código antigo não vale mais.</p>
        <CodigoRecuperacao codigo={novoCodigo.codigo} aoContinuar={() => aceitarDocumento(novoCodigo.dados, novoCodigo.chave)} />
      </Moldura>
    );
  }

  if (modo === 'recuperar') {
    return (
      <Moldura titulo="Recuperar acesso">
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!pinValido(novoPin)) return setErro('O novo PIN precisa ter 6 dígitos.');
            if (novoPin !== confPin) return setErro('Os PINs não conferem.');
            void tentar(async () => {
              const r = await recuperarComCodigo(codigo, novoPin);
              setNovoCodigo({ codigo: r.novoCodigo, dados: r.dados, chave: r.chave });
              setModo('novoCodigo');
            });
          }}
        >
          <div>
            <label htmlFor="codigo-rec" className="rotulo">
              Código de recuperação
            </label>
            <input id="codigo-rec" className="campo num uppercase" autoComplete="off" spellCheck={false} value={codigo} onChange={(ev) => setCodigo(ev.target.value)} autoFocus />
          </div>
          <CampoPin id="rec-pin" rotulo="Novo PIN" valor={novoPin} aoMudar={setNovoPin} />
          <CampoPin id="rec-conf" rotulo="Repita o novo PIN" valor={confPin} aoMudar={setConfPin} />
          {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
          {espera > 0 && <p className="text-sm text-alerta" role="status">Aguarde {espera}s para tentar de novo.</p>}
          <button type="submit" className="btn-primario" disabled={ocupado || espera > 0}>
            {ocupado ? 'Verificando…' : 'Redefinir PIN'}
          </button>
          <button type="button" className="btn-fantasma" onClick={() => (setModo('pin'), setErro(null))}>
            Voltar
          </button>
        </form>
      </Moldura>
    );
  }

  return (
    <Moldura titulo="Desbloquear">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          if (pin.length === 6) void desbloquear(pin);
        }}
      >
        <CampoPin
          id="pin"
          rotulo="PIN"
          valor={pin}
          autoFocus
          aoMudar={(v) => {
            setPin(v);
            if (v.length === 6 && !ocupado && espera === 0) void desbloquear(v);
          }}
        />
        {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
        {espera > 0 && <p className="text-sm text-alerta" role="status">Muitas tentativas. Aguarde {espera}s.</p>}
        <button type="submit" className="btn-primario" disabled={ocupado || espera > 0 || pin.length !== 6}>
          {ocupado ? 'Abrindo…' : 'Desbloquear'}
        </button>
        <button type="button" className="btn-fantasma" onClick={() => (setModo('recuperar'), setErro(null))}>
          Esqueci o PIN
        </button>
      </form>
    </Moldura>
  );
}

export function TelaErroCofre({ mensagem }: { mensagem: string }) {
  return (
    <Moldura titulo="Não foi possível abrir">
      <p className="text-sm" role="alert">
        {mensagem}
      </p>
      <p className="mt-3 text-sm text-fraco">Nada foi apagado. Se você tem backup, pode apagar este cofre e importar o backup depois.</p>
      <div className="mt-4 flex flex-col gap-2">
        <button type="button" className="btn-secundario" onClick={() => location.reload()}>
          Tentar de novo
        </button>
        <button
          type="button"
          className="btn-perigo"
          onClick={async () => {
            if (!window.confirm('Apagar o cofre deste aparelho? Isso é irreversível.')) return;
            await apagarCofre();
            location.reload();
          }}
        >
          Apagar cofre deste aparelho
        </button>
      </div>
    </Moldura>
  );
}
