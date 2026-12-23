import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Brag {
  id: string;
  title: string;
  context: string;
  impact: string;
  metrics: string;
  technologies: string[];
}

@Injectable({ providedIn: 'root' })
export class BragService {
  private readonly http = inject(HttpClient);
  readonly brags = signal<Brag[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  async generateBrag(definition: string): Promise<boolean> {
    definition = definition.trim();
    if (!definition || this.loading()) return false;

    this.loading.set(true);
    this.error.set('');
    try {
      const brag = await firstValueFrom(
        this.http.post<Brag>('/api/brag', { definition }),
      );
      if (!brag?.id) throw new Error('Resposta inválida');
      this.brags.update((items) => [brag, ...items]);
      return true;
    } catch {
      this.error.set('Não foi possível gerar a conquista. Tente novamente.');
      return false;
    } finally {
      this.loading.set(false);
    }
  }
}
