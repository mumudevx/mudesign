import { createToastManager, type ToastAddOptions } from 'reka-ui';

export type ToastTone = 'neutral' | 'success' | 'danger';
export interface ToastData { tone: ToastTone }

// One app-wide manager (Reka UI 2.12 createToastManager), passed to <ToastProvider :toast-manager>
// in Toaster.vue. Because it is a plain module, toasts can be raised from components, stores or
// API helpers alike. Toasts are for confirmations; errors that need action stay inline.
export const toastManager = createToastManager<ToastData>();

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** An action button. `altText` tells screen reader users another way to do it (required by Reka). */
  action?: { label: string; altText: string; onClick?: () => void };
  /** ms before auto-dismiss; 0 keeps it open. Defaults to the provider's duration. */
  duration?: number;
  /** Reusing an id updates that toast in place instead of stacking a duplicate. */
  id?: string;
}

export function toast({ title, description, tone = 'neutral', action, duration, id }: ToastInput): string {
  const options: ToastAddOptions<ToastData> = {
    id, title, description, duration,
    // Failures interrupt (assertive); confirmations wait for a pause in speech (polite).
    type: tone === 'danger' ? 'foreground' : 'background',
    status: tone === 'danger' ? 'error' : tone === 'success' ? 'success' : undefined,
    data: { tone },
    actionProps: action && { label: action.label, altText: action.altText, onClick: action.onClick ? () => action.onClick!() : undefined },
  };
  return toastManager.add(options);
}

export const dismissToast = (id?: string) => toastManager.close(id);
