import { reactive } from 'vue';

export type ToastTone = 'neutral' | 'success' | 'danger';
export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
  open: boolean;
}

// Module-level list so any component can raise a toast; <Toaster> renders it.
const toasts = reactive<ToastItem[]>([]);
let next = 1;

export function useToast() {
  function toast(input: Omit<ToastItem, 'id' | 'open' | 'tone'> & { tone?: ToastTone }) {
    toasts.push({ tone: 'neutral', ...input, id: next++, open: true });
  }
  function remove(id: number) {
    const i = toasts.findIndex((t) => t.id === id);
    if (i > -1) toasts.splice(i, 1);
  }
  return { toasts, toast, remove };
}
