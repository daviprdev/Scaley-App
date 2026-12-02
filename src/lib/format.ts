/** Formatação pt-BR e leitura de valores digitados. Nada de cálculo de negócio aqui. */
import type { Moeda } from '@/types/domain';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dec2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const TRACO = '—';

/** "R$ 1.234,56" ou "1.234,56 USDT". Sinal de menos tipográfico (−) para negativos. */
export function moeda(v: number, m: Moeda = 'BRL'): string {
  const abs = Math.abs(v) < 0.005 ? 0 : v;
  const s = m === 'BRL' ? brl.format(abs) : `${dec2.format(abs)} USDT`;
  return s.replace('-', '−').replace(/\u00a0/g, ' ');
}

/** Com sinal explícito: "+R$ 10,00" / "−R$ 10,00". */
export function moedaSinal(v: number, m: Moeda = 'BRL'): string {
  const s = moeda(Math.abs(v), m);
  if (Math.abs(v) < 0.005) return s;
  return v > 0 ? `+${s}` : `−${s}`;
}

export function moedaOuTraco(v: number | null, m: Moeda = 'BRL'): string {
  return v === null ? TRACO : moeda(v, m);
}

export function pct(v: number | null, casas = 1): string {
  if (v === null) return TRACO;
  return `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`.replace('-', '−');
}

export function numero(v: number | null, casas = 0): string {
  if (v === null) return TRACO;
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).replace('-', '−');
}

export function data(iso: string | null | undefined): string {
  if (!iso) return TRACO;
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export function dataCurta(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function mesAno(m: string): string {
  return `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
}

export function dataHora(iso: string | null): string {
  if (!iso) return TRACO;
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

/**
 * Lê "1.234,56", "1234,56", "1234.56", "R$ 10" → número. Vazio ou inválido → NaN.
 * Regra: se há vírgula, ela é o decimal e pontos são milhar. Sem vírgula, "1.000" é milhar e "10.5" é decimal.
 */
export function lerValor(s: string): number {
  let t = s.replace(/[R$\sUSDT]/gi, '').replace('−', '-');
  if (!t) return Number.NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  // pt-BR: "1.000" e "12.345" são milhar (ponto seguido de exatamente 3 dígitos); "10.5" é decimal.
  else if ((t.match(/\./g) ?? []).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  if (!/^-?\d*\.?\d*$/.test(t) || t === '-' || t === '.') return Number.NaN;
  return Number(t);
}

/** Valor numérico → texto editável ("1234,5"). */
export function paraCampo(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  return String(v).replace('.', ',');
}

/** Rótulo compacto de eixo de gráfico: 2500 → "2,5k". */
export function eixo(v: number): string {
  if (Math.abs(v) >= 1000) return `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`.replace('-', '−');
  return Math.round(v).toLocaleString('pt-BR').replace('-', '−');
}
