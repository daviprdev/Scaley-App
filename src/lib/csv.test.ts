import { describe, expect, it } from 'vitest';
import { gerarCSV } from './csv';

describe('csv', () => {
  it('escapa e usa vírgula decimal', () => {
    expect(gerarCSV([['a;b', 'c"d', 1.5, null], ['=SOMA(A1)', undefined, -2, 'ok']])).toBe(
      '\uFEFF"a;b";"c""d";1,5;\r\n\'=SOMA(A1);;-2;ok',
    );
  });
});
