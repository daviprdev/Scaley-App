/** Aritmética monetária: tudo em reais/unidades com 2 casas, arredondado meio-para-cima. */

export function arred2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
}

export function somar(valores: readonly number[]): number {
  let centavos = 0;
  for (const v of valores) centavos += Math.round(v * 100);
  return centavos / 100;
}

/** Divisão que devolve null quando o divisor é zero (ou o resultado não é finito). */
export function dividir(a: number, b: number): number | null {
  if (b === 0) return null;
  const r = a / b;
  return Number.isFinite(r) ? r : null;
}

export function media(valores: readonly number[]): number | null {
  if (valores.length === 0) return null;
  return valores.reduce((s, v) => s + v, 0) / valores.length;
}
