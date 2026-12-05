import type { Ctx } from '@/domain/base';
import { dataLocal } from '@/lib/calc/datas';

/** Relógio real e ids aleatórios para as mutações. */
export function ctxAgora(): Ctx {
  const agora = new Date();
  return { hoje: dataLocal(agora), agora: agora.toISOString(), novoId: () => crypto.randomUUID() };
}

export function hojeISO(): string {
  return dataLocal(new Date());
}
