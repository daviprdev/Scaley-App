import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp, useEstado } from '@/store/app';
import { useResumoDiario } from '@/hooks/useResumoDiario';
import { aplicarAtualizacao, useAtualizacao } from '@/store/atualizacao';
import { hojeISO } from '@/store/ctx';
import { diasDesdeBackup, precisaAvisoBackup } from '@/store/visoes';
import { LancamentoRapido } from '@/components/Lancamento';
import { abrirLancamento } from '@/store/lancamento';
import { Icone } from '@/components/ui/Icone';
import { NAV_INFERIOR, NAV_PRINCIPAL, NAV_SECUNDARIA, type ItemNav } from './navegacao';

function LinkLateral({ item }: { item: ItemNav }) {
  return (
    <NavLink
      to={item.para}
      end={item.para === '/'}
      className={({ isActive }) =>
        `flex min-h-[40px] items-center gap-3 rounded-raio px-3 text-sm font-medium ${
          isActive ? 'bg-surface2 text-texto underline decoration-2 underline-offset-4' : 'text-fraco hover:bg-surface2 hover:text-texto'
        }`
      }
    >
      <Icone nome={item.icone} tamanho={18} />
      {item.rotulo}
    </NavLink>
  );
}

function StatusGravacao() {
  const g = useApp((s) => s.gravacao);
  const texto = g === 'erro' ? 'Erro ao salvar' : g === 'ok' ? 'Salvo' : 'Salvando…';
  return (
    <span className={`hidden text-xs sm:inline ${g === 'erro' ? 'font-semibold text-neg' : 'text-fraco'}`} role="status" aria-live="polite">
      {texto}
    </span>
  );
}

function AvisoBackup() {
  const e = useEstado();
  const hoje = hojeISO();
  if (!precisaAvisoBackup(e, hoje)) return null;
  const dias = diasDesdeBackup(e, hoje);
  return (
    <div className="border-b border-borda bg-surface2 px-4 py-2 text-sm" role="status">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
        <Icone nome="alerta" tamanho={16} className="text-alerta" />
        <span className="min-w-0 flex-1">
          {dias === null ? 'Você ainda não fez backup.' : `Último backup há ${dias} dias.`} Sem backup, perder o aparelho é perder os dados.
        </span>
        <Link to="/backup" className="font-semibold underline underline-offset-2">
          Fazer backup
        </Link>
      </div>
    </div>
  );
}

function AvisoAtualizacao() {
  const disponivel = useAtualizacao((s) => s.disponivel);
  const [ocupado, setOcupado] = useState(false);
  if (!disponivel) return null;
  return (
    <div className="border-b border-borda bg-surface2 px-4 py-2 text-sm" role="status">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
        <Icone nome="info" tamanho={16} />
        <span className="min-w-0 flex-1">Nova versão do app disponível. Seus dados são salvos antes; depois é só digitar o PIN.</span>
        <button type="button" className="btn-secundario" disabled={ocupado} onClick={() => { setOcupado(true); void aplicarAtualizacao(); }}>
          {ocupado ? 'Atualizando…' : 'Atualizar agora'}
        </button>
      </div>
    </div>
  );
}

function AvisosRotina() {
  const avisos = useApp((s) => s.avisos);
  const dispensar = useApp((s) => s.dispensarAvisos);
  if (!avisos.length) return null;
  return (
    <div className="border-b border-borda bg-surface2 px-4 py-2 text-sm" role="alert">
      <div className="mx-auto flex max-w-6xl items-start gap-2">
        <Icone nome="alerta" tamanho={16} className="mt-0.5 text-alerta" />
        <ul className="min-w-0 flex-1">
          {avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <button type="button" className="btn-fantasma -my-2 px-2" onClick={dispensar} aria-label="Dispensar avisos">
          <Icone nome="fechar" tamanho={16} />
        </button>
      </div>
    </div>
  );
}

/** Atalhos de teclado (desktop): N gasto, R ganho (receita), L bloquear, G início. */
function useAtalhos() {
  const navegar = useNavigate();
  const bloquear = useApp((s) => s.bloquear);
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const alvo = ev.target as HTMLElement;
      if (alvo.closest('input, textarea, select, [contenteditable], dialog')) return;
      const k = ev.key.toLowerCase();
      if (k === 'n') {
        ev.preventDefault();
        abrirLancamento({ tipo: 'despesa' });
      } else if (k === 'r') {
        ev.preventDefault();
        abrirLancamento({ tipo: 'receita' });
      } else if (k === 'l') void bloquear();
      else if (k === 'g') navegar('/');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [navegar, bloquear]);
}

export function Shell() {
  const bloquear = useApp((s) => s.bloquear);
  const mascarado = useApp((s) => s.mascarado);
  const perfil = useEstado().perfil;
  const local = useLocation();
  useAtalhos();
  useResumoDiario();

  useEffect(() => {
    document.getElementById('conteudo')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [local.pathname]);

  return (
    <div className={`min-h-dvh lg:flex ${mascarado ? 'mascarado' : ''}`}>
      <a href="#conteudo" className="sr-only z-[70] rounded bg-texto px-3 py-2 text-bg focus:not-sr-only focus:fixed focus:left-2 focus:top-2">
        Pular para o conteúdo
      </a>

      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-borda bg-surface lg:flex" aria-label="Navegação principal">
        <div className="flex items-center gap-2 border-b border-borda px-4 py-4" style={{ borderBottomColor: 'var(--acento)' }}>
          <span className="text-xl" aria-hidden>
            {perfil.avatarEmoji}
          </span>
          <span className="min-w-0 truncate font-semibold">{perfil.apelido || perfil.nome || 'Painel'}</span>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
          {NAV_PRINCIPAL.map((i) => (
            <LinkLateral key={i.para} item={i} />
          ))}
          <hr className="my-2 border-borda" />
          {NAV_SECUNDARIA.map((i) => (
            <LinkLateral key={i.para} item={i} />
          ))}
        </nav>
        <p className="border-t border-borda px-4 py-2 text-[11px] text-fraco">
          Atalhos: <kbd>N</kbd> gasto · <kbd>R</kbd> ganho · <kbd>L</kbd> bloquear
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="pt-seguro sticky top-0 z-40 border-b-2 bg-surface/95 backdrop-blur"
          style={{ borderBottomColor: 'var(--acento)' }}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 lg:px-8">
            <Link to="/" className="flex min-h-toque min-w-0 items-center gap-2 font-semibold lg:invisible">
              <span aria-hidden className="text-xl">{perfil.avatarEmoji}</span>
              <span className="truncate">{perfil.apelido || perfil.nome || 'Painel'}</span>
            </Link>
            <div className="flex items-center gap-1">
              <StatusGravacao />
              <button type="button" className="btn-fantasma hidden px-3 lg:inline-flex" onClick={() => abrirLancamento({ tipo: 'despesa' })} aria-keyshortcuts="N">
                <span aria-hidden className="text-lg leading-none">−</span> Gasto
              </button>
              <button type="button" className="btn-fantasma hidden px-3 lg:inline-flex" onClick={() => abrirLancamento({ tipo: 'receita' })} aria-keyshortcuts="R">
                <span aria-hidden className="text-lg leading-none">+</span> Ganho
              </button>
              <button type="button" className="btn-fantasma px-2" onClick={() => void bloquear()} aria-label="Bloquear agora" title="Bloquear (L)">
                <Icone nome="cadeado" />
              </button>
            </div>
          </div>
        </header>
        <AvisoAtualizacao />
        <AvisosRotina />
        <AvisoBackup />

        <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <Outlet />
        </main>
      </div>

      {/* FAB (celular/tablet) */}
      <button
        type="button"
        onClick={() => abrirLancamento()}
        aria-label="Novo lançamento"
        className="fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full shadow-lg lg:hidden"
        style={{ bottom: 'calc(76px + env(safe-area-inset-bottom))', background: 'var(--acento)', color: '#0b0d10' }}
      >
        <Icone nome="adicionar" tamanho={26} />
      </button>

      {/* Bottom nav (celular/tablet) */}
      <nav className="pb-seguro fixed inset-x-0 bottom-0 z-40 border-t border-borda bg-surface lg:hidden" aria-label="Navegação principal">
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {NAV_INFERIOR.map((i) => (
            <li key={i.para} className="min-w-0">
              <NavLink
                to={i.para}
                end={i.para === '/'}
                className={({ isActive }) =>
                  `flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                    isActive ? 'text-texto underline decoration-2 underline-offset-4' : 'text-fraco'
                  }`
                }
              >
                <Icone nome={i.icone} tamanho={22} />
                <span className="max-w-full truncate">{i.rotulo}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <LancamentoRapido />
    </div>
  );
}
