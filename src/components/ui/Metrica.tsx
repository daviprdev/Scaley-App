/**
 * Número com explicação: todo número do painel tem fórmula e período acessíveis por clique/toque/teclado
 * (sem depender de hover). A explicação abre num popover ancorado no botão de info.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icone } from './Icone';

interface Props {
  rotulo: string;
  valor: ReactNode;
  formula: string;
  periodo: string;
  detalhe?: ReactNode;
  destaque?: boolean;
  className?: string;
}

export function Metrica({ rotulo, valor, formula, periodo, detalhe, destaque, className = '' }: Props) {
  return (
    <div className={`cartao min-w-0 p-3 ${className}`}>
      <div className="flex items-start justify-between gap-1">
        <span className="min-w-0 text-xs font-medium uppercase tracking-wide text-fraco">{rotulo}</span>
        <Explicacao titulo={rotulo} formula={formula} periodo={periodo} />
      </div>
      <div className={`mt-1 min-w-0 ${destaque ? 'text-lg sm:text-2xl' : 'text-base sm:text-lg'} font-semibold metrica-valor`}>{valor}</div>
      {detalhe && <div className="mt-1 text-xs text-fraco">{detalhe}</div>}
    </div>
  );
}

export function Explicacao({ titulo, formula, periodo }: { titulo: string; formula: string; periodo: string }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (ev: PointerEvent) => {
      if (ref.current && !ref.current.contains(ev.target as Node)) setAberto(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === 'Escape' && setAberto(false);
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  return (
    <div ref={ref} className="relative -mr-2 -mt-2 shrink-0">
      <button
        type="button"
        className="btn-fantasma min-h-toque min-w-toque px-0 text-fraco"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={`Como é calculado: ${titulo}`}
        onClick={() => setAberto((x) => !x)}
      >
        <Icone nome="info" tamanho={16} />
      </button>
      {aberto && (
        <div
          id={id}
          role="note"
          className="absolute right-0 top-full z-30 w-64 max-w-[calc(100vw-2rem)] rounded-raio border border-borda bg-surface2 p-3 text-left text-xs font-normal normal-case tracking-normal text-texto shadow-lg"
        >
          <p className="font-semibold">{titulo}</p>
          <p className="mt-1 break-words font-mono text-[11px] leading-relaxed">{formula}</p>
          <p className="mt-2 text-fraco">Período: {periodo}</p>
        </div>
      )}
    </div>
  );
}
