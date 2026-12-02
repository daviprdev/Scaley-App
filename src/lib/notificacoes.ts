/**
 * Notificações do sistema geradas no próprio aparelho (sem push, sem servidor).
 * Como os dados são cifrados, só há o que notificar com o app desbloqueado.
 */
export function suportaNotificacoes(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function permissaoAtual(): NotificationPermission | 'indisponivel' {
  return suportaNotificacoes() ? Notification.permission : 'indisponivel';
}

export async function pedirPermissao(): Promise<NotificationPermission | 'indisponivel'> {
  if (!suportaNotificacoes()) return 'indisponivel';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

/** Mostra pelo service worker (necessário no Android) ou pela API direta. */
export async function notificar(titulo: string, corpo: string, tag: string): Promise<boolean> {
  if (!suportaNotificacoes() || Notification.permission !== 'granted') return false;
  const opcoes: NotificationOptions = { body: corpo, tag, icon: '/pwa-192.png', badge: '/pwa-192.png' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(titulo, opcoes);
      return true;
    }
    new Notification(titulo, opcoes);
    return true;
  } catch {
    return false;
  }
}
