import { create } from 'zustand';

export type TipoToast = 'sucesso' | 'erro' | 'info' | 'alerta';

export interface Toast {
  id: number;
  tipo: TipoToast;
  texto: string;
}

interface ToastStore {
  toasts: Toast[];
  mostrar: (texto: string, tipo?: TipoToast) => void;
  fechar: (id: number) => void;
}

let seq = 0;

export const useToasts = create<ToastStore>((set, get) => ({
  toasts: [],
  mostrar: (texto, tipo = 'sucesso') => {
    const id = ++seq;
    set({ toasts: [...get().toasts.slice(-2), { id, tipo, texto }] });
    setTimeout(() => get().fechar(id), tipo === 'erro' ? 7000 : 4500);
  },
  fechar: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export const toast = (texto: string, tipo?: TipoToast) => useToasts.getState().mostrar(texto, tipo);
