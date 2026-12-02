import { useEffect, type ReactNode } from 'react';

export function Pagina({ titulo, subtitulo, acoes, children }: { titulo: string; subtitulo?: ReactNode; acoes?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} · Painel`;
  }, [titulo]);
  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-4 lg:px-8 lg:pb-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold lg:text-2xl">{titulo}</h1>
          {subtitulo && <p className="mt-0.5 text-sm text-fraco">{subtitulo}</p>}
        </div>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </div>
      {children}
    </div>
  );
}

export function Secao({ titulo, acoes, children, className = '' }: { titulo: string; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mt-6 min-w-0 ${className}`} aria-label={titulo}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-fraco">{titulo}</h2>
        {acoes}
      </div>
      {children}
    </section>
  );
}
