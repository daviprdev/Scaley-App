import type { ReactNode } from 'react';
import { Icone, type NomeIcone } from './Icone';

type Tom = 'neutro' | 'alerta' | 'negativo' | 'positivo' | 'escopo';

const tons: Record<Tom, string> = {
  neutro: 'border-borda text-fraco',
  alerta: 'border-[color:var(--alerta)] text-alerta',
  negativo: 'border-[color:var(--negativo)] text-neg',
  positivo: 'border-[color:var(--positivo)] text-pos',
  escopo: 'border-[color:var(--acento)] text-acento-texto',
};

/** Selo com texto (e ícone opcional): estado nunca é comunicado só por cor. */
export function Selo({ tom = 'neutro', icone, children, titulo }: { tom?: Tom; icone?: NomeIcone; children: ReactNode; titulo?: string }) {
  return (
    <span title={titulo} className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${tons[tom]}`}>
      {icone && <Icone nome={icone} tamanho={12} />}
      <span className="truncate">{children}</span>
    </span>
  );
}
