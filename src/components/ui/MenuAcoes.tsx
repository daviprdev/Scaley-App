/** Menu de ações acessível (botão + lista), usado quando há mais de 2 ações por linha. */
import { useEffect, useId, useRef, useState } from 'react';
import { Icone, type NomeIcone } from './Icone';

export interface ItemMenu {
  rotulo: string;
  icone: NomeIcone;
  aoClicar: () => void;
  perigo?: boolean;
}

export function MenuAcoes({ itens, rotulo = 'Mais ações' }: { itens: ItemMenu[]; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    raiz.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const fora = (ev: PointerEvent) => !raiz.current?.contains(ev.target as Node) && setAberto(false);
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  const teclas = (ev: React.KeyboardEvent) => {
    const itensEl = [...(raiz.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const i = itensEl.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === 'Escape') {
      setAberto(false);
      botao.current?.focus();
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      itensEl[(i + 1) % itensEl.length]?.focus();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      itensEl[(i - 1 + itensEl.length) % itensEl.length]?.focus();
    } else if (ev.key === 'Tab') setAberto(false);
  };

  return (
    <div ref={raiz} className="relative inline-block" onKeyDown={teclas}>
      <button
        ref={botao}
        type="button"
        className="btn-fantasma px-2"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={rotulo}
        title={rotulo}
        onClick={() => setAberto((x) => !x)}
      >
        <Icone nome="mais" tamanho={20} />
      </button>
      {aberto && (
        <div id={id} role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-[200px] rounded-raio border border-borda bg-surface2 p-1 shadow-lg">
          {itens.map((it) => (
            <button
              key={it.rotulo}
              type="button"
              role="menuitem"
              className={`flex min-h-toque w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-borda focus:bg-borda ${it.perigo ? 'text-neg' : ''}`}
              onClick={() => {
                setAberto(false);
                it.aoClicar();
              }}
            >
              <Icone nome={it.icone} tamanho={18} />
              {it.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
