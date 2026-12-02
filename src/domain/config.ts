/** Configurações e perfil. */
import type { Config, Estado, Perfil } from '@/types/domain';
import { exigir } from './base';

export type PatchConfig = Partial<Omit<Config, 'id' | 'moeda'>>;

export function atualizarConfig(e: Estado, p: PatchConfig): Estado {
  if (p.cotacaoUsdt !== undefined) exigir(Number.isFinite(p.cotacaoUsdt) && p.cotacaoUsdt >= 0, 'Cotação inválida.');
  if (p.bloqueioSegundos !== undefined) {
    exigir(Number.isInteger(p.bloqueioSegundos) && p.bloqueioSegundos >= 15 && p.bloqueioSegundos <= 86_400, 'Tempo de bloqueio entre 15 s e 24 h.');
  }
  if (p.metaGlobal !== undefined && p.metaGlobal !== null) exigir(Number.isFinite(p.metaGlobal) && p.metaGlobal >= 0, 'Meta inválida.');
  if (p.supabaseUrl) exigir(/^https:\/\/[a-z0-9.-]+$/i.test(p.supabaseUrl.replace(/\/+$/, '')), 'URL do Supabase deve ser https://<projeto>.supabase.co');
  const config: Config = { ...e.config, ...p };
  if (p.supabaseUrl !== undefined) config.supabaseUrl = p.supabaseUrl.trim().replace(/\/+$/, '') || undefined;
  if (p.supabaseAnonKey !== undefined) config.supabaseAnonKey = p.supabaseAnonKey.trim() || undefined;
  return { ...e, config: JSON.parse(JSON.stringify(config)) as Config };
}

export function atualizarPerfil(e: Estado, p: Perfil): Estado {
  return {
    ...e,
    perfil: { nome: p.nome.trim().slice(0, 80), apelido: p.apelido.trim().slice(0, 40), avatarEmoji: p.avatarEmoji.trim().slice(0, 16) || '🙂' },
  };
}
