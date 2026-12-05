import { Link } from 'react-router-dom';
import { useApp } from '@/store/app';
import { Pagina } from '@/components/ui/Pagina';
import { Icone } from '@/components/ui/Icone';
import { NAV_INFERIOR, NAV_PRINCIPAL, NAV_SECUNDARIA } from '@/components/layout/navegacao';

export default function Mais() {
  const bloquear = useApp((s) => s.bloquear);
  const fora = new Set(NAV_INFERIOR.map((i) => i.para));
  const itens = [...NAV_PRINCIPAL, ...NAV_SECUNDARIA].filter((i) => !fora.has(i.para));
  return (
    <Pagina titulo="Mais">
      <ul className="cartao divide-y divide-borda">
        {itens.map((i) => (
          <li key={i.para}>
            <Link to={i.para} className="flex min-h-[52px] items-center gap-3 px-4 text-sm font-medium">
              <Icone nome={i.icone} className="text-fraco" /> <span className="flex-1">{i.rotulo}</span> <Icone nome="avancar" tamanho={16} className="text-fraco" />
            </Link>
          </li>
        ))}
        <li>
          <button type="button" className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-sm font-medium" onClick={() => void bloquear()}>
            <Icone nome="cadeado" className="text-fraco" /> Bloquear agora
          </button>
        </li>
      </ul>
    </Pagina>
  );
}
