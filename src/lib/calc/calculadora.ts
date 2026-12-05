/** Calculadora simples de ROI (investido × retornado). */
import { dividir } from './dinheiro';

export interface ResultadoCalculadora {
  lucro: number;
  roi: number | null;
  multiplicador: number | null;
  retornoPorDia: number | null;
  /** Dias para recuperar o investido no ritmo médio informado. */
  paybackDias: number | null;
}

export function calculadoraRoi(investido: number, retorno: number, dias?: number | null): ResultadoCalculadora {
  const temDias = dias !== null && dias !== undefined && dias > 0;
  const porDia = temDias ? retorno / dias : null;
  return {
    lucro: retorno - investido,
    roi: dividir(retorno - investido, investido),
    multiplicador: dividir(retorno, investido),
    retornoPorDia: porDia,
    paybackDias: porDia && porDia > 0 ? Math.ceil(investido / porDia) : null,
  };
}
