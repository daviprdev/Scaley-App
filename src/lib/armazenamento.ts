/**
 * Proteção do armazenamento local.
 * Sem "persistent storage", o navegador pode apagar o IndexedDB sob pressão de espaço
 * (e o Safari do iPhone apaga dados de sites não instalados após ~7 dias sem uso).
 */
export interface EstadoArmazenamento {
  suportado: boolean;
  persistente: boolean;
  usadoBytes: number | null;
  cotaBytes: number | null;
}

export async function pedirArmazenamentoPersistente(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function estadoArmazenamento(): Promise<EstadoArmazenamento> {
  try {
    const st = navigator.storage;
    if (!st?.persisted) return { suportado: false, persistente: false, usadoBytes: null, cotaBytes: null };
    const [persistente, est] = await Promise.all([st.persisted(), st.estimate?.() ?? Promise.resolve({} as StorageEstimate)]);
    return { suportado: true, persistente, usadoBytes: est.usage ?? null, cotaBytes: est.quota ?? null };
  } catch {
    return { suportado: false, persistente: false, usadoBytes: null, cotaBytes: null };
  }
}

/** O app está instalado (aberto como app, não como aba do navegador)? */
export function rodandoComoApp(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
