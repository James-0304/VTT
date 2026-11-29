import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  title: string;
  body?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  readonly toasts = signal<ToastMessage[]>([]);

  show(kind: ToastMessage['kind'], title: string, body?: string): void {
    const id = this.nextId++;
    this.toasts.update((list) => [...list, { id, kind, title, body }]);
    if (kind !== 'error') {
      setTimeout(() => this.dismiss(id), 4500);
    }
  }

  success(title: string, body?: string): void {
    this.show('success', title, body);
  }

  error(title: string, body?: string): void {
    this.show('error', title, body);
  }

  info(title: string, body?: string): void {
    this.show('info', title, body);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
