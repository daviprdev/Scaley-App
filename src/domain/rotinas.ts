/** Rotinas automáticas ao desbloquear (e periodicamente): fechar faturas e gerar assinaturas. */
import type { Estado } from '@/types/domain';
import { deveFechar } from '@/lib/calc/cartao';
import type { Ctx } from './base';
import { gerarAssinaturas } from './assinaturas';

export interface ResultadoRotinas {
  estado: Estado;
  mudou: boolean;
  faturasFechadas: number;
  assinaturasGeradas: number;
  avisos: string[];
}

export function executarRotinas(e: Estado, ctx: Ctx): ResultadoRotinas {
  let faturasFechadas = 0;
  const faturas = e.faturas.map((f) => {
    if (!deveFechar(f, ctx.hoje)) return f;
    faturasFechadas++;
    return { ...f, status: 'fechada' as const };
  });
  const r = gerarAssinaturas({ ...e, faturas }, ctx);
  return {
    estado: r.estado,
    mudou: faturasFechadas > 0 || r.geradas > 0,
    faturasFechadas,
    assinaturasGeradas: r.geradas,
    avisos: r.avisos,
  };
}
