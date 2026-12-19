import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import type { EventDTO } from '@cfp/shared-types';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-event-registration',
  styleUrl: './app.css',
  template: `
    <main lang="pt-BR">
      <header>
        <p class="eyebrow">Eventos</p>
        <h1>Cadastrar evento</h1>
        <p class="intro">Informe onde e quando o evento vai acontecer e quantas pessoas poderão participar.</p>
      </header>
      <form (submit)="submit($event)" (input)="status.set('')" [attr.aria-busy]="sending()">
        <p class="form-note">Todos os campos são obrigatórios.</p>
        <div>
          <label for="name">Nome do evento</label>
          <input id="name" name="name" required pattern=".*\\S.*" />
        </div>
        <div>
          <label for="address">Endereço</label>
          <input id="address" name="address" required pattern=".*\\S.*" />
        </div>
        <div>
          <label for="capacity">Capacidade</label>
          <input id="capacity" name="capacity" type="number" min="1" max="9007199254740991" required />
        </div>
        <div>
          <label for="date">Data do evento</label>
          <input id="date" name="date" type="date" required />
        </div>
        <button type="submit" [disabled]="sending()">
          {{ sending() ? 'Cadastrando…' : 'Cadastrar evento' }}
        </button>
        <p role="status">{{ status() }}</p>
      </form>
    </main>
  `,
})
export class EventRegistration {
  private readonly http = inject(HttpClient);
  protected readonly sending = signal(false);
  protected readonly status = signal('');

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.sending()) return;

    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);
    const payload: EventDTO = {
      name: String(data.get('name')).trim(),
      address: String(data.get('address')).trim(),
      capacity: Number(data.get('capacity')),
      date: String(data.get('date')),
    };

    this.sending.set(true);
    this.status.set('');
    try {
      await firstValueFrom(this.http.post('/api/events', payload));
      form.reset();
      this.status.set('Evento cadastrado com sucesso.');
    } catch {
      this.status.set('Não foi possível cadastrar o evento. Confira os dados e tente novamente.');
    } finally {
      this.sending.set(false);
    }
  }
}
