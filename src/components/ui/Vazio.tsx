import type { ReactNode } from 'react';
import { Icone, type NomeIcone } from './Icone';

/** Estado vazio que orienta o primeiro passo. */
export function Vazio({ icone = 'info', titulo, children, acao }: { icone?: NomeIcone; titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="cartao flex flex-col items-center gap-2 px-4 py-8 text-center">
      <Icone nome={icone} tamanho={28} className="text-fraco" />
      <p className="font-semibold">{titulo}</p>
      {children && <div className="max-w-md text-sm text-fraco">{children}</div>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}
