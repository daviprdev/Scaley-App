/**
 * Utilitários de data puros. Datas de calendário são strings 'YYYY-MM-DD';
 * toda aritmética é feita em UTC para não sofrer com fuso/horário de verão.
 */
import type { DataISO, MesISO } from '@/types/domain';

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_MES = /^\d{4}-\d{2}$/;

const p2 = (n: number) => String(n).padStart(2, '0');

export function ehDataISO(s: string): boolean {
  if (!RE_DATA.test(s)) return false;
  const [a, m, d] = s.split('-').map(Number) as [number, number, number];
  return m >= 1 && m <= 12 && d >= 1 && d <= diasNoMes(a, m);
}

export function ehMesISO(s: string): boolean {
  if (!RE_MES.test(s)) return false;
  const m = Number(s.slice(5, 7));
  return m >= 1 && m <= 12;
}

/** Data local de um instante (o relógio é sempre passado de fora). */
export function dataLocal(instante: Date): DataISO {
  return `${instante.getFullYear()}-${p2(instante.getMonth() + 1)}-${p2(instante.getDate())}`;
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

function paraUTC(d: DataISO): number {
  const [a, m, dia] = d.split('-').map(Number) as [number, number, number];
  return Date.UTC(a, m - 1, dia);
}

function deUTC(ms: number): DataISO {
  const x = new Date(ms);
  return `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}`;
}

export function somarDias(d: DataISO, n: number): DataISO {
  return deUTC(paraUTC(d) + n * 86_400_000);
}

/** b − a, em dias. */
export function diferencaDias(a: DataISO, b: DataISO): number {
  return Math.round((paraUTC(b) - paraUTC(a)) / 86_400_000);
}

export function mesDe(d: DataISO): MesISO {
  return d.slice(0, 7);
}

export function somarMeses(m: MesISO, n: number): MesISO {
  const a = Number(m.slice(0, 4));
  const mm = Number(m.slice(5, 7)) - 1 + n;
  const ano = a + Math.floor(mm / 12);
  const mes = ((mm % 12) + 12) % 12;
  return `${ano}-${p2(mes + 1)}`;
}

/** Data do 'dia' dentro do mês, limitada ao último dia (31 em fevereiro → 28/29). */
export function dataNoMes(m: MesISO, dia: number): DataISO {
  const a = Number(m.slice(0, 4));
  const mm = Number(m.slice(5, 7));
  const d = Math.min(Math.max(1, Math.trunc(dia)), diasNoMes(a, mm));
  return `${m}-${p2(d)}`;
}

/** Meses de 'de' até 'ate', inclusive. Vazio se de > ate. */
export function intervaloMeses(de: MesISO, ate: MesISO): MesISO[] {
  const r: MesISO[] = [];
  let m = de;
  while (m <= ate && r.length < 1200) {
    r.push(m);
    m = somarMeses(m, 1);
  }
  return r;
}

/** Verdadeiro se d está em (fim − n dias, fim]. */
export function naJanela(d: DataISO, fim: DataISO, n: number): boolean {
  return d <= fim && d > somarDias(fim, -n);
}
