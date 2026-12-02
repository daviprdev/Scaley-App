/** Contexto e utilitários comuns das mutações de domínio. */
import type { DataISO, Estado } from '@/types/domain';
import { arred2 } from '@/lib/calc/dinheiro';
import { ehDataISO } from '@/lib/calc/datas';

/** Relógio e gerador de id injetados: as mutações ficam determinísticas em teste. */
export interface Ctx {
  hoje: DataISO;
  agora: string;
  novoId: () => string;
}

export class ErroDominio extends Error {
  override name = 'ErroDominio';
}

export function falhar(msg: string): never {
  throw new ErroDominio(msg);
}

export function exigir(cond: unknown, msg: string): asserts cond {
  if (!cond) falhar(msg);
}

export function buscar<T extends { id: string }>(lista: readonly T[], id: string | undefined, rotulo: string): T {
  const x = id ? lista.find((i) => i.id === id) : undefined;
  if (!x) falhar(`${rotulo} não encontrado(a).`);
  return x;
}

export function valorPositivo(v: number, rotulo = 'Valor'): number {
  exigir(Number.isFinite(v) && v > 0, `${rotulo} deve ser maior que zero.`);
  const r = arred2(v);
  exigir(r > 0, `${rotulo} deve ser maior que zero.`);
  return r;
}

export function valorNaoNegativo(v: number, rotulo = 'Valor'): number {
  exigir(Number.isFinite(v) && v >= 0, `${rotulo} não pode ser negativo.`);
  return arred2(v);
}

export function inteiroNaoNegativo(v: number, rotulo: string): number {
  exigir(Number.isInteger(v) && v >= 0, `${rotulo} deve ser um inteiro ≥ 0.`);
  return v;
}

export function dataValida(d: string, rotulo = 'Data'): DataISO {
  exigir(ehDataISO(d), `${rotulo} inválida.`);
  return d;
}

export function diaDoMes(d: number, rotulo: string): number {
  exigir(Number.isInteger(d) && d >= 1 && d <= 31, `${rotulo} deve ser entre 1 e 31.`);
  return d;
}

export function nome(s: string, rotulo = 'Nome', max = 80): string {
  const t = s.trim();
  exigir(t.length > 0, `${rotulo} é obrigatório.`);
  exigir(t.length <= max, `${rotulo} muito longo.`);
  return t;
}

/** Substitui um item por id, preservando a ordem. */
export function trocar<T extends { id: string }>(lista: readonly T[], item: T): T[] {
  return lista.map((x) => (x.id === item.id ? item : x));
}

export type Mutacao<I = void> = (e: Estado, input: I, ctx: Ctx) => Estado;
