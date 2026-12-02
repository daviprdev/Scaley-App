/**
 * Valor monetário. Verde/vermelho só em valores, e sempre com sinal (cor nunca é o único indicador).
 */
import type { Moeda } from '@/types/domain';
import { moeda, moedaSinal, TRACO } from '@/lib/format';

interface Props {
  v: number | null;
  m?: Moeda;
  /** 'sinal' colore e mostra +/−; 'negativo' só destaca negativos; 'neutro' não colore. */
  modo?: 'sinal' | 'negativo' | 'neutro';
  className?: string;
}

export function Valor({ v, m = 'BRL', modo = 'negativo', className = '' }: Props) {
  if (v === null) return <span className={`num text-fraco ${className}`}>{TRACO}</span>;
  const neg = v < -0.004;
  const pos = v > 0.004;
  const cor = modo === 'neutro' ? '' : neg ? 'text-neg' : modo === 'sinal' && pos ? 'text-pos' : '';
  const texto = modo === 'sinal' ? moedaSinal(v, m) : moeda(v, m);
  return <span className={`num ${cor} ${className}`}>{texto}</span>;
}
