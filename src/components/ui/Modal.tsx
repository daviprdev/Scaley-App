/**
 * Diálogo nativo (<dialog> modal): foco preso, Esc fecha, foco volta ao gatilho.
 * No celular vira bottom sheet; no desktop, modal centralizado.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icone } from './Icone';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
  rodape?: ReactNode;
  largura?: 'md' | 'lg';
}

export function Modal({ aberto, aoFechar, titulo, children, rodape, largura = 'md' }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) {
      const gatilho = document.activeElement as HTMLElement | null;
      d.showModal();
      return () => {
        if (d.open) d.close();
        gatilho?.focus?.();
      };
    }
    if (!aberto && d.open) d.close();
    return undefined;
  }, [aberto]);

  if (!aberto) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(ev) => {
        ev.preventDefault();
        fechar.current();
      }}
      onClick={(ev) => {
        if (ev.target === ref.current) fechar.current();
      }}
      className={`anim-subir m-0 mt-auto w-full max-w-full overflow-hidden rounded-t-2xl border border-borda bg-surface p-0 sm:m-auto sm:rounded-raio ${
        largura === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'
      }`}
      style={{ maxHeight: 'min(92dvh, 900px)' }}
    >
      <div className="flex max-h-[inherit] flex-col" style={{ maxHeight: 'min(92dvh, 900px)' }}>
        <header className="flex items-center justify-between gap-2 border-b border-borda px-4 py-2">
          <h2 id={idTitulo} className="min-w-0 truncate text-base font-semibold">
            {titulo}
          </h2>
          <button type="button" className="btn-fantasma -mr-2 px-2" onClick={() => fechar.current()} aria-label="Fechar">
            <Icone nome="fechar" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
        {rodape && <footer className="pb-seguro flex flex-wrap justify-end gap-2 border-t border-borda px-4 py-3">{rodape}</footer>}
      </div>
    </dialog>
  );
}
