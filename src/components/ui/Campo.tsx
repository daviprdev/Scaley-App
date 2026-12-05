import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface Base {
  rotulo: string;
  dica?: ReactNode;
  erro?: string | null;
  className?: string;
}

function Envoltorio({ id, rotulo, dica, erro, className = '', children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="rotulo">
        {rotulo}
      </label>
      {children}
      {dica && !erro && (
        <p id={`${id}-dica`} className="mt-1 text-xs text-fraco">
          {dica}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} className="mt-1 text-xs font-medium text-neg" role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

export function Campo({ rotulo, dica, erro, className, numerico, ...input }: Base & { numerico?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} rotulo={rotulo} dica={dica} erro={erro} className={className}>
      <input
        id={id}
        className={numerico ? 'campo num' : 'campo'}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : dica ? `${id}-dica` : undefined}
        {...input}
      />
    </Envoltorio>
  );
}

/** Valor monetário: teclado numérico no celular, aceita "1.234,56". */
export function CampoValor(props: Base & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <Campo inputMode="decimal" autoComplete="off" enterKeyHint="next" placeholder="0,00" numerico {...props} />;
}

export function Selecao({ rotulo, dica, erro, className, children, ...sel }: Base & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} rotulo={rotulo} dica={dica} erro={erro} className={className}>
      <select
        id={id}
        className="campo appearance-auto"
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : dica ? `${id}-dica` : undefined}
        {...sel}
      >
        {children}
      </select>
    </Envoltorio>
  );
}

export function AreaTexto({ rotulo, dica, erro, className, ...ta }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} rotulo={rotulo} dica={dica} erro={erro} className={className}>
      <textarea id={id} className="campo min-h-[88px] py-2" {...ta} />
    </Envoltorio>
  );
}

/** Grupo de opções exclusivas (botões com aria-pressed), acessível por teclado. */
export function Opcoes<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  className = '',
}: {
  rotulo: string;
  valor: T;
  opcoes: readonly { valor: T; rotulo: ReactNode }[];
  aoMudar: (v: T) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <fieldset className={`min-w-0 ${className}`} aria-labelledby={id}>
      <legend id={id} className="rotulo">
        {rotulo}
      </legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => (
          <button key={o.valor} type="button" className="chip" aria-pressed={o.valor === valor} onClick={() => aoMudar(o.valor)}>
            {o.rotulo}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
