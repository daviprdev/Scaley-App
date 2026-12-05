import { useToasts } from '@/store/toasts';
import { Icone } from './Icone';

const icones = { sucesso: 'ok', erro: 'alerta', info: 'info', alerta: 'alerta' } as const;
const rotulos = { sucesso: 'Sucesso', erro: 'Erro', info: 'Aviso', alerta: 'Atenção' } as const;

/** Região aria-live: leitores de tela anunciam cada toast. */
export function Toasts() {
  const { toasts, fechar } = useToasts();
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:right-6 lg:items-end"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tipo === 'erro' ? 'alert' : 'status'}
          className="anim-subir pointer-events-auto flex w-full max-w-md items-start gap-2 rounded-raio border border-borda bg-surface2 p-3 text-sm shadow-lg"
        >
          <Icone nome={icones[t.tipo]} className={t.tipo === 'erro' ? 'text-neg' : t.tipo === 'alerta' ? 'text-alerta' : 'text-fraco'} />
          <p className="min-w-0 flex-1">
            <span className="sr-only">{rotulos[t.tipo]}: </span>
            {t.texto}
          </p>
          <button type="button" className="-m-2 min-h-toque min-w-toque text-fraco" onClick={() => fechar(t.id)} aria-label="Fechar aviso">
            <Icone nome="fechar" tamanho={16} className="mx-auto" />
          </button>
        </div>
      ))}
    </div>
  );
}
