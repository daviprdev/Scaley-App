import { describe, expect, it } from 'vitest';
import { aplicarMapeamento, chaveImportacao, dataOFX, decodificarArquivo, lerCSV, lerData, lerNumero, lerOFX, sugerirMapeamento } from './extrato';

const OFX = `OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL
<BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201000000[-3:BRT]<TRNAMT>-45.90<FITID>abc1<MEMO>Mercado &amp; Cia</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261202
<TRNAMT>1500,00
<FITID>abc2
<NAME>Pix recebido
<MEMO>Pix recebido
</STMTTRN>
<STMTTRN><DTPOSTED>xx<TRNAMT>1</STMTTRN>
</BANKTRANLIST>
<LEDGERBAL><BALAMT>2054.10<DTASOF>20261202</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe('extrato OFX', () => {
  it('lê transações, saldo e moeda (SGML sem fechamento)', () => {
    const r = lerOFX(OFX);
    expect(r.linhas).toEqual([
      { data: '2026-12-01', valor: -45.9, descricao: 'Mercado & Cia', idExterno: 'abc1' },
      { data: '2026-12-02', valor: 1500, descricao: 'Pix recebido', idExterno: 'abc2' },
    ]);
    expect(r.saldo).toEqual({ valor: 2054.1, data: '2026-12-02' });
    expect(r.moeda).toBe('BRL');
  });
  it('OFX sem transações e arquivo inválido', () => {
    expect(lerOFX('<OFX><CURDEF>BRL</OFX>').linhas).toEqual([]);
    expect(() => lerOFX('data,valor')).toThrow();
    expect(dataOFX(null)).toBeNull();
    expect(dataOFX('20261340')).toBeNull();
  });
});

describe('números e datas de extrato', () => {
  it('lê formatos brasileiros e americanos', () => {
    expect(lerNumero('R$ -1.234,56')).toBe(-1234.56);
    expect(lerNumero('1,234.56')).toBe(1234.56);
    expect(lerNumero('-123.45')).toBe(-123.45);
    expect(lerNumero('(50,00)')).toBe(-50);
    expect(lerNumero('1.234.567')).toBe(1234567);
    expect(lerNumero('10,5')).toBe(10.5);
    expect(lerNumero('+7')).toBe(7);
    expect(lerNumero('30,00-')).toBe(-30);
    expect(lerNumero('abc')).toBeNaN();
    expect(lerNumero('')).toBeNaN();
  });
  it('datas', () => {
    expect(lerData('02/12/2026')).toBe('2026-12-02');
    expect(lerData('2/1/26')).toBe('2026-01-02');
    expect(lerData('2026-12-02T10:00')).toBe('2026-12-02');
    expect(lerData('2026/12/02')).toBe('2026-12-02');
    expect(lerData('31/02/2026')).toBeNull();
    expect(lerData('ontem')).toBeNull();
  });
});

describe('extrato CSV', () => {
  it('Nubank conta (vírgula, aspas) com mapeamento sugerido', () => {
    const t = lerCSV('\uFEFFData,Valor,Identificador,Descrição\n01/12/2026,-45.90,id1,"Compra no débito - Mercado, Centro"\n02/12/2026,1500.00,id2,Transferência recebida\n\nxx,1,id3,ruim\n');
    expect(t.delimitador).toBe(',');
    const m = sugerirMapeamento(t.cabecalho);
    expect(m).toMatchObject({ data: 0, valor: 1, descricao: 3, id: 2 });
    const r = aplicarMapeamento(t.linhas, m);
    expect(r.linhas[0]).toEqual({ data: '2026-12-01', valor: -45.9, descricao: 'Compra no débito - Mercado, Centro', idExterno: 'id1' });
    expect(r.linhas).toHaveLength(2);
    expect(r.ignoradas).toBe(1);
  });
  it('colunas de entrada/saída com ponto e vírgula, e inversão de sinal (fatura)', () => {
    const t = lerCSV('Data;Histórico;Crédito;Débito\n01/12/2026;Salário;3.000,00;\n02/12/2026;Aluguel;;1.200,00\n03/12/2026;Nada;;\n');
    const m = sugerirMapeamento(t.cabecalho);
    expect(m.valor).toBe(-1);
    const r = aplicarMapeamento(t.linhas, m);
    expect(r.linhas.map((l) => l.valor)).toEqual([3000, -1200]);
    expect(r.ignoradas).toBe(1);
    const fatura = lerCSV('date,title,amount\n2026-12-01,Uber "Trip",23.5\n');
    const mf = { ...sugerirMapeamento(fatura.cabecalho), inverterSinal: true };
    expect(aplicarMapeamento(fatura.linhas, mf).linhas[0]).toEqual({ data: '2026-12-01', valor: -23.5, descricao: 'Uber Trip' });
    expect(aplicarMapeamento([['01/12/2026', '10']], { ...mf, descricao: -1, data: 0, valor: 1, id: -1, inverterSinal: false }).linhas[0]?.descricao).toBe('Sem descrição');
    expect(() => lerCSV('só cabeçalho')).toThrow();
    expect(lerCSV('a\tb\n1\t"x""y"\r\n').linhas[0]).toEqual(['1', 'x"y']);
  });
  it('chave de duplicidade e decodificação', () => {
    expect(chaveImportacao('c', { data: '2026-12-01', valor: -1, descricao: 'X', idExterno: '9' })).toBe('c|id|9');
    expect(chaveImportacao('c', { data: '2026-12-01', valor: -1, descricao: ' Mercado  X ' })).toBe('c|2026-12-01|-1.00|mercado x');
    expect(decodificarArquivo(new TextEncoder().encode('ação').buffer as ArrayBuffer)).toBe('ação');
    expect(decodificarArquivo(new Uint8Array([0x61, 0xe7, 0xe3, 0x6f]).buffer)).toBe('ação');
  });
});
