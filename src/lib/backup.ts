/**
 * Backup: o estado inteiro cifrado com uma senha própria (independente do PIN).
 * O backup remoto envia só esse blob cifrado ao Supabase Storage do próprio usuário.
 */
import {
  bytesAleatorios, cifrarTexto, decifrarTexto, deBase64, derivarChave, ITERACOES_PBKDF2, paraBase64, TAMANHO_SALT,
} from '@/lib/crypto/cripto';

export const FORMATO_BACKUP = 'painel-financeiro-backup';
export const BUCKET_REMOTO = 'painel-backup';
export const ARQUIVO_REMOTO = 'backup-atual.json';

export interface ArquivoBackup {
  formato: typeof FORMATO_BACKUP;
  versao: 1;
  iteracoes: number;
  salt: string;
  iv: string;
  ciphertext: string;
  criadoEm: string;
}

export class ErroBackup extends Error {}

export function senhaBackupValida(s: string): boolean {
  return s.length >= 8;
}

export async function gerarBackup(estado: unknown, senha: string, iteracoes = ITERACOES_PBKDF2): Promise<string> {
  if (!senhaBackupValida(senha)) throw new ErroBackup('A senha do backup precisa ter ao menos 8 caracteres.');
  const salt = bytesAleatorios(TAMANHO_SALT);
  const chave = await derivarChave(senha, salt, iteracoes);
  const c = await cifrarTexto(chave, JSON.stringify(estado));
  const arq: ArquivoBackup = {
    formato: FORMATO_BACKUP,
    versao: 1,
    iteracoes,
    salt: paraBase64(salt),
    iv: c.iv,
    ciphertext: c.ciphertext,
    criadoEm: new Date().toISOString(),
  };
  return JSON.stringify(arq);
}

/** Decifra o arquivo e devolve o JSON bruto (a validação de esquema vem depois). */
export async function abrirBackup(texto: string, senha: string): Promise<unknown> {
  let arq: Partial<ArquivoBackup>;
  try {
    arq = JSON.parse(texto) as Partial<ArquivoBackup>;
  } catch {
    throw new ErroBackup('Arquivo não é um backup válido.');
  }
  if (arq.formato !== FORMATO_BACKUP || !arq.salt || !arq.iv || !arq.ciphertext || typeof arq.iteracoes !== 'number') {
    throw new ErroBackup('Arquivo não é um backup deste app.');
  }
  if (arq.iteracoes < 100_000 || arq.iteracoes > 10_000_000) throw new ErroBackup('Parâmetros do backup inválidos.');
  let texto2: string;
  try {
    const chave = await derivarChave(senha, deBase64(arq.salt), arq.iteracoes);
    texto2 = await decifrarTexto(chave, { iv: arq.iv, ciphertext: arq.ciphertext });
  } catch {
    throw new ErroBackup('Senha incorreta ou arquivo adulterado.');
  }
  return JSON.parse(texto2) as unknown;
}

function urlObjeto(base: string, caminho: string): string {
  const u = new URL(base);
  if (u.protocol !== 'https:') throw new ErroBackup('A URL do Supabase precisa ser https.');
  return `${u.origin}/storage/v1/object/${BUCKET_REMOTO}/${caminho}`;
}

function cabecalhos(anonKey: string): HeadersInit {
  return { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
}

/** Envia o blob cifrado (atual + cópia datada). Nenhum dado em claro sai do aparelho. */
export async function enviarRemoto(url: string, anonKey: string, blobCifrado: string): Promise<void> {
  const datado = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  for (const caminho of [ARQUIVO_REMOTO, datado]) {
    const r = await fetch(urlObjeto(url, caminho), {
      method: 'POST',
      headers: { ...cabecalhos(anonKey), 'Content-Type': 'application/json', 'x-upsert': 'true' },
      body: blobCifrado,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!r.ok) throw new ErroBackup(`Supabase recusou o envio (${r.status}). Verifique bucket "${BUCKET_REMOTO}" e políticas.`);
  }
}

export async function baixarRemoto(url: string, anonKey: string): Promise<string> {
  const r = await fetch(urlObjeto(url, ARQUIVO_REMOTO), {
    headers: cabecalhos(anonKey),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (!r.ok) throw new ErroBackup(`Não foi possível baixar o backup remoto (${r.status}).`);
  return r.text();
}

export const DIAS_AVISO_BACKUP = 7;
