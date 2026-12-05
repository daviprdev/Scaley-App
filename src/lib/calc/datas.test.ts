import { describe, expect, it } from 'vitest';
import {
  dataLocal, dataNoMes, diasNoMes, diferencaDias, ehDataISO, ehMesISO, intervaloMeses, mesDe, naJanela, somarDias, somarMeses,
} from './datas';

describe('datas', () => {
  it('valida datas e meses', () => {
    expect(ehDataISO('2026-02-28')).toBe(true);
    expect(ehDataISO('2026-02-29')).toBe(false);
    expect(ehDataISO('2024-02-29')).toBe(true);
    expect(ehDataISO('2026-13-01')).toBe(false);
    expect(ehDataISO('26-01-01')).toBe(false);
    expect(ehMesISO('2026-12')).toBe(true);
    expect(ehMesISO('2026-00')).toBe(false);
    expect(ehMesISO('2026-1')).toBe(false);
  });
  it('dataLocal usa o relógio local', () => {
    expect(dataLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
  it('dias no mês', () => {
    expect(diasNoMes(2026, 2)).toBe(28);
    expect(diasNoMes(2028, 2)).toBe(29);
    expect(diasNoMes(2026, 12)).toBe(31);
  });
  it('soma dias atravessando mês e ano', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(diferencaDias('2026-01-01', '2026-03-01')).toBe(59);
  });
  it('meses', () => {
    expect(mesDe('2026-07-15')).toBe('2026-07');
    expect(somarMeses('2026-12', 1)).toBe('2027-01');
    expect(somarMeses('2026-01', -1)).toBe('2025-12');
    expect(somarMeses('2026-05', -17)).toBe('2024-12');
    expect(intervaloMeses('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(intervaloMeses('2027-02', '2026-11')).toEqual([]);
  });
  it('dataNoMes limita ao último dia', () => {
    expect(dataNoMes('2026-02', 31)).toBe('2026-02-28');
    expect(dataNoMes('2026-04', 0)).toBe('2026-04-01');
    expect(dataNoMes('2026-04', 9)).toBe('2026-04-09');
  });
  it('janela (fim − n, fim]', () => {
    expect(naJanela('2026-01-10', '2026-01-10', 7)).toBe(true);
    expect(naJanela('2026-01-04', '2026-01-10', 7)).toBe(true);
    expect(naJanela('2026-01-03', '2026-01-10', 7)).toBe(false);
    expect(naJanela('2026-01-11', '2026-01-10', 7)).toBe(false);
  });
});
