/**
 * Cofre: um documento cifrado com uma chave de dados (DEK) aleatória.
 * A DEK é guardada duas vezes, embrulhada pelo PIN e pelo código de recuperação.
 * Assim o código redefine o PIN sem recifrar (nem perder) os dados.
 */
import { db, type RegistroVault } from '@/lib/db';
import {
  bytesAleatorios, cifrar, cifrarTexto, decifrar, decifrarTexto, derivarChave, gerarCodigoRecuperacao, importarChaveDados,
  ITERACOES_PBKDF2, normalizarCodigo, paraBase64, deBase64, pinValido, TAMANHO_SALT, type Bytes,
} from './cripto';

export class ErroCofre extends Error {
  constructor(
    message: string,
    readonly codigo: 'credencial' | 'bloqueado' | 'inexistente' | 'corrompido' | 'invalido',
    readonly esperarMs = 0,
  ) {
    super(message);
  }
}

const ID = 'principal' as const;
export const TENTATIVAS_LIVRES = 5;
const ATRASO_BASE_MS = 30_000;
const ATRASO_MAX_MS = 60 * 60_000;

export async function existeCofre(): Promise<boolean> {
  return (await db.vault.get(ID)) !== undefined;
}

/** Atraso após a N-ésima falha: livre até 5; depois 30 s, 60 s, 120 s… até 1 h. */
export function atrasoPorFalhas(falhas: number): number {
  if (falhas < TENTATIVAS_LIVRES) return 0;
  return Math.min(ATRASO_MAX_MS, ATRASO_BASE_MS * 2 ** (falhas - TENTATIVAS_LIVRES));
}

export async function estadoTentativas(agora = Date.now()): Promise<{ falhas: number; esperarMs: number }> {
  const t = await db.meta.get('tentativas');
  if (!t) return { falhas: 0, esperarMs: 0 };
  return { falhas: t.falhas, esperarMs: Math.max(0, t.bloqueadoAte - agora) };
}

async function registrarFalha(agora = Date.now()): Promise<number> {
  const t = await db.meta.get('tentativas');
  const falhas = (t?.falhas ?? 0) + 1;
  const atraso = atrasoPorFalhas(falhas);
  await db.meta.put({ id: 'tentativas', falhas, bloqueadoAte: agora + atraso });
  return atraso;
}

async function zerarTentativas(): Promise<void> {
  await db.meta.delete('tentativas');
}

async function exigirLiberado(): Promise<void> {
  const { esperarMs } = await estadoTentativas();
  if (esperarMs > 0) {
    throw new ErroCofre('Muitas tentativas. Aguarde para tentar de novo.', 'bloqueado', esperarMs);
  }
}

async function lerRegistro(): Promise<RegistroVault> {
  const r = await db.vault.get(ID);
  if (!r) throw new ErroCofre('Nenhum cofre encontrado neste aparelho.', 'inexistente');
  return r;
}

export interface Sessao {
  chave: CryptoKey;
  /** Documento decifrado (JSON bruto, ainda não validado). */
  dados: unknown;
}

/** Cria o cofre com o estado inicial. Devolve o código de recuperação (mostrado uma única vez). */
export async function criarCofre(
  pin: string,
  estadoInicial: unknown,
  versao: number,
  iteracoes = ITERACOES_PBKDF2,
): Promise<{ chave: CryptoKey; codigoRecuperacao: string }> {
  if (!pinValido(pin)) throw new ErroCofre('O PIN precisa ter 6 dígitos.', 'invalido');
  if (await existeCofre()) throw new ErroCofre('Já existe um cofre neste aparelho.', 'invalido');
  const dek = bytesAleatorios(32);
  const codigo = gerarCodigoRecuperacao();
  const saltPin = bytesAleatorios(TAMANHO_SALT);
  const saltRec = bytesAleatorios(TAMANHO_SALT);
  const [kPin, kRec, chave] = await Promise.all([
    derivarChave(pin, saltPin, iteracoes),
    derivarChave(normalizarCodigo(codigo), saltRec, iteracoes),
    importarChaveDados(dek),
  ]);
  const [chavePin, rec, doc] = await Promise.all([
    cifrar(kPin, dek),
    cifrar(kRec, dek),
    cifrarTexto(chave, JSON.stringify(estadoInicial)),
  ]);
  dek.fill(0);
  await db.vault.put({
    id: ID,
    salt: paraBase64(saltPin),
    iv: doc.iv,
    ciphertext: doc.ciphertext,
    versao,
    atualizadoEm: new Date().toISOString(),
    chavePin,
    recuperacao: { ...rec, salt: paraBase64(saltRec) },
    iteracoes,
  });
  await zerarTentativas();
  return { chave, codigoRecuperacao: codigo };
}

async function abrirDocumento(r: RegistroVault, dek: Bytes): Promise<Sessao> {
  const chave = await importarChaveDados(dek);
  dek.fill(0);
  try {
    const texto = await decifrarTexto(chave, { iv: r.iv, ciphertext: r.ciphertext });
    return { chave, dados: JSON.parse(texto) as unknown };
  } catch {
    throw new ErroCofre('O cofre está corrompido e não pôde ser lido.', 'corrompido');
  }
}

async function dekPorPin(r: RegistroVault, pin: string): Promise<Bytes> {
  const k = await derivarChave(pin, deBase64(r.salt), r.iteracoes);
  return decifrar(k, r.chavePin);
}

/** PIN errado não revela nada: só "credencial inválida" e o atraso progressivo. */
export async function abrirComPin(pin: string): Promise<Sessao> {
  await exigirLiberado();
  const r = await lerRegistro();
  let dek: Bytes;
  try {
    if (!pinValido(pin)) throw new Error('formato');
    dek = await dekPorPin(r, pin);
  } catch {
    const atraso = await registrarFalha();
    throw new ErroCofre('PIN incorreto.', 'credencial', atraso);
  }
  await zerarTentativas();
  return abrirDocumento(r, dek);
}

/**
 * Usa o código de recuperação (uso único) para definir um novo PIN.
 * Gera e devolve um novo código; o antigo deixa de funcionar.
 */
export async function recuperarComCodigo(codigo: string, novoPin: string): Promise<Sessao & { novoCodigo: string }> {
  if (!pinValido(novoPin)) throw new ErroCofre('O novo PIN precisa ter 6 dígitos.', 'invalido');
  await exigirLiberado();
  const r = await lerRegistro();
  let dek: Bytes;
  try {
    const k = await derivarChave(normalizarCodigo(codigo), deBase64(r.recuperacao.salt), r.iteracoes);
    dek = await decifrar(k, r.recuperacao);
  } catch {
    const atraso = await registrarFalha();
    throw new ErroCofre('Código de recuperação inválido.', 'credencial', atraso);
  }
  const novoCodigo = gerarCodigoRecuperacao();
  const saltPin = bytesAleatorios(TAMANHO_SALT);
  const saltRec = bytesAleatorios(TAMANHO_SALT);
  const [kPin, kRec] = await Promise.all([
    derivarChave(novoPin, saltPin, r.iteracoes),
    derivarChave(normalizarCodigo(novoCodigo), saltRec, r.iteracoes),
  ]);
  const [chavePin, rec] = await Promise.all([cifrar(kPin, dek), cifrar(kRec, dek)]);
  await db.vault.update(ID, { salt: paraBase64(saltPin), chavePin, recuperacao: { ...rec, salt: paraBase64(saltRec) } });
  await zerarTentativas();
  const sessao = await abrirDocumento(r, dek);
  return { ...sessao, novoCodigo };
}

/** Troca de PIN exige o PIN atual. Não muda o código de recuperação nem recifra os dados. */
export async function trocarPin(pinAtual: string, novoPin: string): Promise<void> {
  if (!pinValido(novoPin)) throw new ErroCofre('O novo PIN precisa ter 6 dígitos.', 'invalido');
  await exigirLiberado();
  const r = await lerRegistro();
  let dek: Bytes;
  try {
    dek = await dekPorPin(r, pinAtual);
  } catch {
    const atraso = await registrarFalha();
    throw new ErroCofre('PIN atual incorreto.', 'credencial', atraso);
  }
  const saltPin = bytesAleatorios(TAMANHO_SALT);
  const kPin = await derivarChave(novoPin, saltPin, r.iteracoes);
  const chavePin = await cifrar(kPin, dek);
  dek.fill(0);
  await db.vault.update(ID, { salt: paraBase64(saltPin), chavePin });
  await zerarTentativas();
}

/** Grava o estado inteiro cifrado (IV novo a cada gravação). */
export async function gravarDocumento(chave: CryptoKey, dados: unknown, versao: number): Promise<void> {
  const doc = await cifrarTexto(chave, JSON.stringify(dados));
  const n = await db.vault.update(ID, { iv: doc.iv, ciphertext: doc.ciphertext, versao, atualizadoEm: new Date().toISOString() });
  if (n === 0) throw new ErroCofre('Cofre não encontrado ao gravar.', 'inexistente');
}

/** Apaga tudo deste aparelho. Irreversível. */
export async function apagarCofre(): Promise<void> {
  await db.transaction('rw', db.vault, db.meta, async () => {
    await db.vault.clear();
    await db.meta.clear();
  });
}
