import { useState, type ReactNode } from 'react';
import { useDesktop } from '@/hooks/useMedia';
import { Modal } from './Modal';
import { Icone } from './Icone';

/** Filtros inline no desktop; em bottom sheet no celular/tablet. */
export function Filtros({ children, resumo }: { children: ReactNode; resumo?: string }) {
  const desktop = useDesktop();
  const [aberto, setAberto] = useState(false);
  if (desktop) return <div className="cartao mb-4 grid grid-cols-2 gap-3 p-3 xl:grid-cols-4">{children}</div>;
  return (
    <div className="mb-4">
      <button type="button" className="btn-secundario w-full justify-between" onClick={() => setAberto(true)} aria-haspopup="dialog">
        <span className="flex min-w-0 items-center gap-2">
          <Icone nome="ajuste" tamanho={18} /> <span className="truncate">Filtros{resumo ? `: ${resumo}` : ''}</span>
        </span>
      </button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Filtros" rodape={<button type="button" className="btn-primario" onClick={() => setAberto(false)}>Aplicar</button>}>
        <div className="flex flex-col gap-4">{children}</div>
      </Modal>
    </div>
  );
}
