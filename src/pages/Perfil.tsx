import { useState, type FormEvent } from 'react';
import { atualizarPerfil } from '@/domain/config';
import { ErroCofre, trocarPin } from '@/lib/crypto/vault';
import { pinValido } from '@/lib/crypto/cripto';
import { executar, useEstado } from '@/store/app';
import { toast } from '@/store/toasts';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Campo } from '@/components/ui/Campo';

const AVATARES = ['🙂', '😎', '🦊', '🐺', '🦁', '🐯', '🦉', '🚀', '💼', '🔥', '⚡', '🎯'];

export default function Perfil() {
  const e = useEstado();
  const [nome, setNome] = useState(e.perfil.nome);
  const [apelido, setApelido] = useState(e.perfil.apelido);
  const [avatar, setAvatar] = useState(e.perfil.avatarEmoji);
  const [atual, setAtual] = useState('');
  const [novo, setNovo] = useState('');
  const [conf, setConf] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erroPin, setErroPin] = useState<string | null>(null);

  async function mudarPin(ev: FormEvent) {
    ev.preventDefault();
    setErroPin(null);
    if (!pinValido(novo)) return setErroPin('O novo PIN precisa ter 6 dígitos.');
    if (novo !== conf) return setErroPin('Os PINs não conferem.');
    setOcupado(true);
    try {
      await trocarPin(atual, novo);
      toast('PIN alterado. O código de recuperação continua o mesmo.');
      setAtual(''); setNovo(''); setConf('');
    } catch (err) {
      setErroPin(err instanceof ErroCofre ? err.message : 'Falha ao trocar o PIN.');
    } finally {
      setOcupado(false);
    }
  }

  const pin = (rotulo: string, v: string, set: (s: string) => void) => (
    <Campo rotulo={rotulo} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={v} onChange={(ev) => set(ev.target.value.replace(/\D/g, '').slice(0, 6))} numerico />
  );

  return (
    <Pagina titulo="Perfil">
      <form className="cartao flex flex-col gap-4 p-4" onSubmit={(ev) => { ev.preventDefault(); executar((est) => atualizarPerfil(est, { nome, apelido, avatarEmoji: avatar }), 'Perfil salvo.'); }}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} maxLength={80} />
          <Campo rotulo="Apelido" value={apelido} onChange={(ev) => setApelido(ev.target.value)} maxLength={40} />
        </div>
        <fieldset>
          <legend className="rotulo">Avatar</legend>
          <div className="flex flex-wrap gap-1">
            {AVATARES.map((a) => <button key={a} type="button" className="chip min-w-toque justify-center px-0 text-xl" aria-pressed={avatar === a} aria-label={`Avatar ${a}`} onClick={() => setAvatar(a)}>{a}</button>)}
          </div>
        </fieldset>
        <div><button type="submit" className="btn-primario">Salvar perfil</button></div>
      </form>

      <Secao titulo="Trocar PIN">
        <form className="cartao flex flex-col gap-4 p-4" onSubmit={mudarPin} noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {pin('PIN atual', atual, setAtual)}
            {pin('Novo PIN', novo, setNovo)}
            {pin('Repita o novo PIN', conf, setConf)}
          </div>
          {erroPin && <p className="text-sm font-medium text-neg" role="alert">{erroPin}</p>}
          <div><button type="submit" className="btn-primario" disabled={ocupado || atual.length !== 6}>{ocupado ? 'Trocando…' : 'Trocar PIN'}</button></div>
        </form>
      </Secao>
    </Pagina>
  );
}
