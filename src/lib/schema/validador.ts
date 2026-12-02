/**
 * Validador de esquema mínimo, sem dependências. Cada validador devolve a lista de erros com caminho.
 * Usado para aceitar backups/cofres apenas quando a forma é exatamente a esperada.
 */
export type Validador = (v: unknown, caminho: string) => string[];

const tipo = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

export const str =
  (opts: { min?: number; max?: number; padrao?: RegExp } = {}): Validador =>
  (v, c) => {
    if (typeof v !== 'string') return [`${c}: esperado texto, veio ${tipo(v)}`];
    if (opts.min !== undefined && v.length < opts.min) return [`${c}: texto curto demais`];
    if (opts.max !== undefined && v.length > opts.max) return [`${c}: texto longo demais`];
    if (opts.padrao && !opts.padrao.test(v)) return [`${c}: formato inválido`];
    return [];
  };

export const num =
  (opts: { min?: number; max?: number; inteiro?: boolean; positivo?: boolean } = {}): Validador =>
  (v, c) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return [`${c}: esperado número finito`];
    if (opts.inteiro && !Number.isInteger(v)) return [`${c}: esperado inteiro`];
    if (opts.positivo && !(v > 0)) return [`${c}: deve ser > 0`];
    if (opts.min !== undefined && v < opts.min) return [`${c}: abaixo de ${opts.min}`];
    if (opts.max !== undefined && v > opts.max) return [`${c}: acima de ${opts.max}`];
    return [];
  };

export const bool: Validador = (v, c) => (typeof v === 'boolean' ? [] : [`${c}: esperado booleano`]);

export const um =
  <T extends string>(...valores: T[]): Validador =>
  (v, c) =>
    typeof v === 'string' && (valores as string[]).includes(v) ? [] : [`${c}: valor fora de ${valores.join('|')}`];

export const literal =
  (valor: string | number): Validador =>
  (v, c) =>
    v === valor ? [] : [`${c}: esperado ${String(valor)}`];

export const opcional =
  (val: Validador): Validador =>
  (v, c) =>
    v === undefined ? [] : val(v, c);

export const anulavel =
  (val: Validador): Validador =>
  (v, c) =>
    v === null ? [] : val(v, c);

export const lista =
  (val: Validador, max = 200_000): Validador =>
  (v, c) => {
    if (!Array.isArray(v)) return [`${c}: esperado lista`];
    if (v.length > max) return [`${c}: lista grande demais`];
    const erros: string[] = [];
    for (let i = 0; i < v.length && erros.length < 50; i++) erros.push(...val(v[i], `${c}[${i}]`));
    return erros;
  };

export const registro =
  (val: Validador): Validador =>
  (v, c) => {
    if (tipo(v) !== 'object') return [`${c}: esperado objeto`];
    return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => val(x, `${c}.${k}`));
  };

/** Objeto com campos conhecidos. Campos extras são rejeitados (evita lixo/injeção em backup). */
export const obj =
  (campos: Record<string, Validador>, { extras = false } = {}): Validador =>
  (v, c) => {
    if (tipo(v) !== 'object') return [`${c}: esperado objeto`];
    const o = v as Record<string, unknown>;
    const erros: string[] = [];
    for (const [k, val] of Object.entries(campos)) erros.push(...val(o[k], `${c}.${k}`));
    if (!extras) for (const k of Object.keys(o)) if (!(k in campos)) erros.push(`${c}.${k}: campo desconhecido`);
    return erros;
  };
