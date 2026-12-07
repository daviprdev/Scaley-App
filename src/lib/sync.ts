/**
 * Transporte da sincronização: um blob cifrado por conta no Supabase Storage
 * (mesmo bucket do backup remoto, caminho sync/<usuario>/cofre.json).
 * A senha da conta deriva a chave que cifra o blob; o servidor nunca vê os dados.
 */
import { BUCKET_REMOTO, ErroBackup } from './backup';

export function caminhoSync(usuario: string): string {
  // O Storage não aceita '%40' no caminho: higieniza para [a-z0-9-].
  const slug = usuario.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'conta';
  return `sync/${slug}/cofre.json`;
}

function urlObjeto(base: string, caminho: string): string {
  const u = new URL(base);
  if (u.protocol !== 'https:') throw new ErroBackup('A URL do Supabase precisa ser https.');
  return `${u.origin}/storage/v1/object/${BUCKET_REMOTO}/${caminho}`;
}

function cabecalhos(anonKey: string): HeadersInit {
  return { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
}

/** Envia o blob cifrado da conta (substitui o anterior). */
export async function enviarSync(url: string, anonKey: string, usuario: string, blobCifrado: string): Promise<void> {
  const r = await fetch(urlObjeto(url, caminhoSync(usuario)), {
    method: 'POST',
    headers: { ...cabecalhos(anonKey), 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: blobCifrado,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!r.ok) throw new ErroBackup(`Supabase recusou o envio (${r.status}). Verifique o bucket e as políticas.`);
}

/** Baixa o blob da conta; null se a conta ainda não tem dados.
 *  O Storage responde 404 — ou 400 com código NoSuchKey — quando o objeto não existe. */
export async function baixarSync(url: string, anonKey: string, usuario: string): Promise<string | null> {
  const r = await fetch(urlObjeto(url, caminhoSync(usuario)), {
    headers: cabecalhos(anonKey),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (r.status === 404) return null;
  if (!r.ok) {
    // Supabase devolve 400 com { code: 'NoSuchKey' } para objeto inexistente: conta nova.
    const corpo = await r.text().catch(() => '');
    if (corpo.includes('NoSuchKey') || corpo.includes('not_found')) return null;
    throw new ErroBackup(`Não foi possível baixar da conta (${r.status}).`);
  }
  return r.text();
}

export function usuarioSyncValido(u: string): boolean {
  return /^\S{1,100}$/.test(u.trim());
}

export function senhaSyncValida(s: string): boolean {
  return s.length >= 8;
}
