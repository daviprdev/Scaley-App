/**
 * Leitura de extratos bancários no próprio aparelho (nada sai do dispositivo).
 * OFX (padrão dos bancos brasileiros) e CSV genérico com mapeamento de colunas.
 */
import type { DataISO } from '@/types/domain';
import { ehDataISO } from './calc/datas';

export interface LinhaExtrato {
  data: DataISO;
  /** Com sinal: positivo = entrada (ganho), negativo = saída (gasto). */
  valor: number;
  descricao: string;
  /** Identificador do banco (FITID no OFX), quando existir. */
  idExterno?: string;
}

export interface ResultadoOFX {
  linhas: LinhaExtrato[];
  saldo: { valor: number; data: DataISO | null } | null;
  moeda: string | null;
}

const ENTIDADES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ' };
const decodificar = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (m) => ENTIDADES[m] ?? m).replace(/\s+/g, ' ').trim();

function campo(bloco: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(bloco);
  return m?.[1] !== undefined ? m[1].trim() : null;
}

/** "20261202120000" (com ou sem fuso entre colchetes) → "2026-12-02". */
export function dataOFX(s: string | null): DataISO | null {
  const m = s ? /^(\d{4})(\d{2})(\d{2})/.exec(s) : null;
  if (!m) return null;
  const d = `${m[1]}-${m[2]}-${m[3]}`;
  return ehDataISO(d) ? d : null;
}

/**
 * Número de extrato: "R$ -1.234,56", "1,234.56", "-123.45", "(50,00)", "1.234".
 * O último separador ('.' ou ',') seguido de 1–2 dígitos é o decimal; os demais são milhar.
 */
export function lerNumero(bruto: string): number {
  let s = bruto.trim().replace(/[R$\sUSDTBRL]/gi, '').replace('−', '-');
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith('-')) {
    neg = !neg;
    s = s.slice(0, -1);
  }
  if (s.startsWith('-')) {
    neg = !neg;
    s = s.slice(1);
  } else if (s.startsWith('+')) s = s.slice(1);
  if (!s || !/^[\d.,]+$/.test(s)) return Number.NaN;
  const m = /[.,](\d{1,2})$/.exec(s);
  let inteiro = s;
  let dec = '';
  if (m && !(m[0][0] === '.' && (s.match(/\./g) ?? []).length > 1 && m[1]!.length === 3)) {
    inteiro = s.slice(0, m.index);
    dec = m[1]!;
  }
  inteiro = inteiro.replace(/[.,]/g, '');
  const n = Number(`${inteiro || '0'}.${dec || '0'}`);
  return neg ? -n : n;
}

export function lerOFX(texto: string): ResultadoOFX {
  if (!/<OFX>/i.test(texto) || !/<STMTTRN>/i.test(texto)) {
    if (/<OFX>/i.test(texto)) return { linhas: [], saldo: null, moeda: campo(texto, 'CURDEF') };
    throw new Error('Arquivo não parece um OFX.');
  }
  const linhas: LinhaExtrato[] = [];
  const blocos = texto.split(/<STMTTRN>/i).slice(1);
  for (const b0 of blocos) {
    const b = b0.split(/<\/STMTTRN>/i)[0] ?? b0;
    const data = dataOFX(campo(b, 'DTPOSTED'));
    const valor = lerNumero(campo(b, 'TRNAMT') ?? '');
    if (!data || !Number.isFinite(valor) || valor === 0) continue;
    const memo = campo(b, 'MEMO');
    const nome = campo(b, 'NAME');
    const descricao = decodificar([nome, memo].filter((x, i, a) => x && a.indexOf(x) === i).join(' - ') || 'Sem descrição');
    const id = campo(b, 'FITID');
    linhas.push({ data, valor: Math.round(valor * 100) / 100, descricao: descricao.slice(0, 300), ...(id ? { idExterno: id } : {}) });
  }
  const ledger = /<LEDGERBAL>([\s\S]*?)(<\/LEDGERBAL>|<AVAILBAL>|$)/i.exec(texto)?.[1];
  const saldoValor = ledger ? lerNumero(campo(ledger, 'BALAMT') ?? '') : Number.NaN;
  return {
    linhas,
    saldo: Number.isFinite(saldoValor) ? { valor: saldoValor, data: dataOFX(campo(ledger ?? '', 'DTASOF')) } : null,
    moeda: campo(texto, 'CURDEF'),
  };
}

/* ───────────── CSV ───────────── */

export interface TabelaCSV {
  cabecalho: string[];
  linhas: string[][];
  delimitador: string;
}

function dividirLinhas(texto: string, delim: string): string[][] {
  const out: string[][] = [];
  let linha: string[] = [];
  let celula = '';
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') {
        celula += '"';
        i++;
      } else if (c === '"') aspas = false;
      else celula += c;
    } else if (c === '"') aspas = true;
    else if (c === delim) {
      linha.push(celula);
      celula = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(celula);
      if (linha.some((x) => x.trim() !== '')) out.push(linha);
      linha = [];
      celula = '';
    } else celula += c;
  }
  linha.push(celula);
  if (linha.some((x) => x.trim() !== '')) out.push(linha);
  return out.map((l) => l.map((x) => x.trim()));
}

export function lerCSV(texto: string): TabelaCSV {
  const limpo = texto.replace(/^\uFEFF/, '');
  const primeira = limpo.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const conta = (d: string) => primeira.split(d).length - 1;
  const delimitador = [';', ',', '\t'].reduce((a, b) => (conta(b) > conta(a) ? b : a), ';');
  const todas = dividirLinhas(limpo, delimitador);
  if (todas.length < 2) throw new Error('CSV sem linhas de dados.');
  return { cabecalho: todas[0]!, linhas: todas.slice(1), delimitador };
}

/** "02/12/2026", "2/12/26", "2026-12-02", "02-12-2026", "2026/12/02" → ISO. */
export function lerData(s: string): DataISO | null {
  const t = s.trim().slice(0, 10);
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(t);
  if (m) return valida(m[1]!, m[2]!, m[3]!);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(t);
  if (m) return valida(m[3]!.length === 2 ? `20${m[3]}` : m[3]!, m[2]!, m[1]!);
  return null;
}

function valida(a: string, m: string, d: string): DataISO | null {
  const iso = `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return ehDataISO(iso) ? iso : null;
}

export interface Mapeamento {
  data: number;
  descricao: number;
  /** Coluna única com sinal… */
  valor: number;
  /** …ou colunas separadas de entrada e saída (−1 = não usar). */
  entrada: number;
  saida: number;
  /** Para faturas de cartão, onde compra vem positiva. */
  inverterSinal: boolean;
  id: number;
}

const acha = (cab: string[], ...padroes: RegExp[]) => {
  const n = cab.map((c) => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());
  for (const p of padroes) {
    const i = n.findIndex((c) => p.test(c));
    if (i >= 0) return i;
  }
  return -1;
};

/** Sugere colunas pelos nomes mais comuns (Nubank, Inter, Itaú, C6, Banco do Brasil…). */
export function sugerirMapeamento(cabecalho: string[]): Mapeamento {
  return {
    data: Math.max(0, acha(cabecalho, /^data/, /^date/, /lancamento/, /^dt/)),
    descricao: acha(cabecalho, /descri/, /^title/, /historico/, /^memo/, /estabelec/, /lancamento/, /^nome/),
    valor: acha(cabecalho, /^valor/, /^amount/, /^quantia/, /^montante/),
    entrada: acha(cabecalho, /entrada/, /credito/, /^credit/),
    saida: acha(cabecalho, /saida/, /debito/, /^debit/),
    inverterSinal: false,
    id: acha(cabecalho, /identificador/, /^id$/, /fitid/, /documento/),
  };
}

export function aplicarMapeamento(linhas: string[][], m: Mapeamento): { linhas: LinhaExtrato[]; ignoradas: number } {
  const out: LinhaExtrato[] = [];
  let ignoradas = 0;
  for (const l of linhas) {
    const data = lerData(l[m.data] ?? '');
    let valor = Number.NaN;
    if (m.valor >= 0) valor = lerNumero(l[m.valor] ?? '');
    else {
      const e = m.entrada >= 0 ? lerNumero(l[m.entrada] ?? '') : Number.NaN;
      const s = m.saida >= 0 ? lerNumero(l[m.saida] ?? '') : Number.NaN;
      valor = (Number.isFinite(e) ? Math.abs(e) : 0) - (Number.isFinite(s) ? Math.abs(s) : 0);
      if (!Number.isFinite(e) && !Number.isFinite(s)) valor = Number.NaN;
    }
    if (m.inverterSinal) valor = -valor;
    if (!data || !Number.isFinite(valor) || valor === 0) {
      ignoradas++;
      continue;
    }
    const id = m.id >= 0 ? (l[m.id] ?? '').trim() : '';
    out.push({
      data,
      valor: Math.round(valor * 100) / 100,
      descricao: (m.descricao >= 0 ? (l[m.descricao] ?? '') : '').replace(/\s+/g, ' ').trim().slice(0, 300) || 'Sem descrição',
      ...(id ? { idExterno: id } : {}),
    });
  }
  return { linhas: out, ignoradas };
}

/** Chave para não importar a mesma linha duas vezes no mesmo destino. */
export function chaveImportacao(destinoId: string, l: LinhaExtrato): string {
  if (l.idExterno) return `${destinoId}|id|${l.idExterno}`;
  const desc = l.descricao.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60);
  return `${destinoId}|${l.data}|${l.valor.toFixed(2)}|${desc}`;
}

/** Texto de arquivo bancário: tenta UTF-8; se houver caracteres inválidos, usa Windows-1252. */
export function decodificarArquivo(bytes: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  if (!utf8.includes('\uFFFD')) return utf8;
  return new TextDecoder('windows-1252').decode(bytes);
}
