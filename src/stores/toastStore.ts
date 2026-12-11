import { create } from 'zustand';

export type ToastTone = 'violet' | 'blush' | 'lavender';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface ToastState {
  current: ToastItem | null;
  show: (input: { title: string; message?: string; tone?: ToastTone }) => void;
  dismiss: () => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: ({ title, message, tone = 'violet' }) => {
    if (timer) clearTimeout(timer);
    const id = `toast-${Date.now()}`;
    set({ current: { id, title, message, tone } });
    timer = setTimeout(() => {
      set((state) => (state.current?.id === id ? { current: null } : state));
    }, 3200);
  },
  dismiss: () => {
    if (timer) clearTimeout(timer);
    set({ current: null });
  },
}));
