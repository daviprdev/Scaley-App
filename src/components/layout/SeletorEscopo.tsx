import type { Escopo } from '@/types/domain';
import { trocarEscopo, useEscopo } from '@/store/app';

const OPCOES: { valor: Escopo; rotulo: string }[] = [
  { valor: 'pessoal', rotulo: 'Pessoal' },
  { valor: 'operacional', rotulo: 'Operacional' },
];

/** Seletor global de escopo, sempre visível. Cada escopo tem sua cor (âmbar / ciano) + texto. */
export function SeletorEscopo() {
  const escopo = useEscopo();
  return (
    <div role="radiogroup" aria-label="Escopo" className="flex shrink-0 rounded-full border border-borda bg-surface2 p-0.5">
      {OPCOES.map((o) => {
        const ativo = o.valor === escopo;
        return (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => trocarEscopo(o.valor)}
            className={`min-h-[40px] rounded-full px-3 text-sm font-semibold transition-colors sm:px-4 ${
              ativo ? 'text-bg' : 'text-fraco hover:text-texto'
            }`}
            style={ativo ? { background: o.valor === 'pessoal' ? 'var(--acento-pessoal)' : 'var(--acento-operacional)', color: '#0b0d10' } : undefined}
          >
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}
