/**
 * Simulador de operação: sem reposição, a base de contas decai pelo churn.
 * Dia 0 = investimento inicial (contasIniciais × custoPorConta).
 */
import type { EntradasSimulacao } from '@/types/domain';
import { contasMinimasEquilibrio, roi } from './operacao';

export interface DiaSimulado {
  dia: number;
  contas: number;
  banidas: number;
  receita: number;
  custo: number;
  lucro: number;
  lucroAcum: number;
}

export interface ResultadoSimulacao {
  dias: DiaSimulado[];
  investimentoInicial: number;
  receitaTotal: number;
  custoTotal: number;
  lucroTotal: number;
  roiProjetado: number | null;
  /** Primeiro dia em que o lucro diário fica negativo, ou null. */
  pontoPrejuizo: number | null;
  /** Primeiro dia em que o lucro acumulado fica ≥ 0, ou null. */
  diaPayback: number | null;
  contasMinimasEquilibrio: number | null;
}

export const LIMITE_DIAS_SIMULACAO = 730;

export function validarEntradas(e: EntradasSimulacao): string[] {
  const erros: string[] = [];
  if (!(e.contasIniciais >= 0)) erros.push('Contas iniciais deve ser ≥ 0.');
  if (!(e.custoPorConta >= 0)) erros.push('Custo por conta deve ser ≥ 0.');
  if (!(e.churnDiario >= 0 && e.churnDiario <= 1)) erros.push('Churn diário deve estar entre 0% e 100%.');
  if (!(e.receitaPorContaDia >= 0)) erros.push('Receita por conta deve ser ≥ 0.');
  if (!(e.custoFixoDiario >= 0)) erros.push('Custo fixo diário deve ser ≥ 0.');
  if (!(Number.isInteger(e.dias) && e.dias >= 1 && e.dias <= LIMITE_DIAS_SIMULACAO)) {
    erros.push(`Dias deve ser inteiro entre 1 e ${LIMITE_DIAS_SIMULACAO}.`);
  }
  return erros;
}

export function simular(e: EntradasSimulacao): ResultadoSimulacao {
  const investimentoInicial = e.contasIniciais * e.custoPorConta;
  const dias: DiaSimulado[] = [];
  let contas = e.contasIniciais;
  let lucroAcum = -investimentoInicial;
  let receitaTotal = 0;
  let custoTotal = investimentoInicial;
  let pontoPrejuizo: number | null = null;
  let diaPayback: number | null = null;

  for (let dia = 1; dia <= e.dias; dia++) {
    const banidas = contas * e.churnDiario;
    contas = contas - banidas;
    const receita = contas * e.receitaPorContaDia;
    const custo = e.custoFixoDiario;
    const lucro = receita - custo;
    lucroAcum += lucro;
    receitaTotal += receita;
    custoTotal += custo;
    if (pontoPrejuizo === null && lucro < 0) pontoPrejuizo = dia;
    if (diaPayback === null && lucroAcum >= 0 && (investimentoInicial > 0 || custoTotal > 0)) diaPayback = dia;
    dias.push({ dia, contas, banidas, receita, custo, lucro, lucroAcum });
  }

  return {
    dias,
    investimentoInicial,
    receitaTotal,
    custoTotal,
    lucroTotal: receitaTotal - custoTotal,
    roiProjetado: roi(receitaTotal, custoTotal),
    pontoPrejuizo,
    diaPayback,
    contasMinimasEquilibrio: contasMinimasEquilibrio(
      e.custoFixoDiario,
      e.receitaPorContaDia,
      0,
      e.churnDiario,
      e.custoPorConta,
    ),
  };
}
