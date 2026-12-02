/**
 * Primitivas WebCrypto: PBKDF2-SHA256 (600.000 iterações, salt 16 bytes) → AES-GCM 256 (IV 12 bytes por gravação).
 * Nada aqui toca disco ou estado; só bytes.
 */

export const ITERACOES_PBKDF2 = 600_000;
export const TAMANHO_SALT = 16;
export const TAMANHO_IV = 12;

/** Bytes sobre ArrayBuffer (exigido pelos tipos de WebCrypto no TS ≥ 5.7). */
export type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();
const dec = new TextDecoder();

function sutil(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('WebCrypto indisponível. Use um navegador atualizado em contexto seguro (https ou localhost).');
  return s;
}

export function bytesAleatorios(n: number): Bytes {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

export function paraBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function deBase64(s: string): Bytes {
  const bin = atob(s);
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}

/** Deriva uma chave AES-GCM 256 de um segredo (PIN, código, senha de backup). Não extraível. */
export async function derivarChave(segredo: string, salt: Bytes, iteracoes = ITERACOES_PBKDF2): Promise<CryptoKey> {
  const base = await sutil().importKey('raw', new Uint8Array(enc.encode(segredo)), 'PBKDF2', false, ['deriveKey']);
  return sutil().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iteracoes },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function importarChaveDados(raw: Bytes): Promise<CryptoKey> {
  return sutil().importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export interface Cifrado {
  iv: string;
  ciphertext: string;
}

export async function cifrar(chave: CryptoKey, dados: Bytes): Promise<Cifrado> {
  const iv = bytesAleatorios(TAMANHO_IV);
  const ct = await sutil().encrypt({ name: 'AES-GCM', iv }, chave, dados);
  return { iv: paraBase64(iv), ciphertext: paraBase64(new Uint8Array(ct)) };
}

/** Lança se a chave estiver errada ou o conteúdo adulterado (tag GCM inválida). */
export async function decifrar(chave: CryptoKey, c: Cifrado): Promise<Bytes> {
  const pt = await sutil().decrypt({ name: 'AES-GCM', iv: deBase64(c.iv) }, chave, deBase64(c.ciphertext));
  return new Uint8Array(pt);
}

export async function cifrarTexto(chave: CryptoKey, texto: string): Promise<Cifrado> {
  return cifrar(chave, new Uint8Array(enc.encode(texto)));
}

export async function decifrarTexto(chave: CryptoKey, c: Cifrado): Promise<string> {
  return dec.decode(await decifrar(chave, c));
}

/** Alfabeto Crockford (sem I, L, O, U) para o código de recuperação. */
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 24 símbolos × 5 bits = 120 bits de entropia, em 6 grupos de 4. */
export function gerarCodigoRecuperacao(): string {
  const b = bytesAleatorios(24);
  let s = '';
  for (const x of b) s += ALFABETO[x & 31];
  return s.match(/.{4}/g)!.join('-');
}

export function normalizarCodigo(c: string): string {
  return c
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[OIL]/g, (x) => (x === 'O' ? '0' : '1'));
}

export function pinValido(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}
