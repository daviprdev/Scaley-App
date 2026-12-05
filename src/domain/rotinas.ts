/** Rotinas automáticas ao desbloquear (e periodicamente): fechar faturas e gerar assinaturas. */
import type { Estado } from '@/types/domain';
import { deveFechar } from '@/lib/calc/cartao';
import type { Ctx } from './base';
import { gerarAssinaturas } from './assinaturas';
import { removerDadosExemplo } from './seed';

export interface ResultadoRotinas {
  estado: Estado;
  mudou: boolean;
  faturasFechadas: number;
  assinaturasGeradas: number;
  exemplosRemovidos: number;
  avisos: string[];
}

export function executarRotinas(e0: Estado, ctx: Ctx): ResultadoRotinas {
  const limpo = removerDadosExemplo(e0);
  const e = limpo.estado;
  let faturasFechadas = 0;
  const faturas = e.faturas.map((f) => {
    if (!deveFechar(f, ctx.hoje)) return f;
    faturasFechadas++;
    return { ...f, status: 'fechada' as const };
  });
  const r = gerarAssinaturas({ ...e, faturas }, ctx);
  return {
    estado: r.estado,
    mudou: faturasFechadas > 0 || r.geradas > 0 || limpo.removidos > 0,
    faturasFechadas,
    assinaturasGeradas: r.geradas,
    exemplosRemovidos: limpo.removidos,
    avisos: r.avisos,
  };
}
