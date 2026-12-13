import { writable } from 'svelte/store';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
}

export interface ShowToastOptions {
  title: string;
  message?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

export const toasts = writable<ToastItem[]>([]);

/**
 * Dismisses a toast notification by its identifier.
 * @param {string} id - Toast identifier to remove.
 * @returns {void}
 */
export function dismissToast(id: string): void {
  toasts.update((list) => list.filter((item) => item.id !== id));
}

/**
 * Displays a toast notification and automatically dismisses it after `durationMs`.
 * @param {ShowToastOptions} options - Toast title, optional message, variant, and auto-hide duration.
 * @returns {string} Generated identifier of the created toast.
 */
export function showToast(options: ShowToastOptions): string {
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const item: ToastItem = {
    id,
    title: options.title,
    message: options.message,
    variant: options.variant ?? 'info'
  };

  toasts.update((list) => [...list, item]);

  const durationMs = options.durationMs ?? 4000;
  if (durationMs > 0) {
    setTimeout(() => dismissToast(id), durationMs);
  }

  return id;
}
