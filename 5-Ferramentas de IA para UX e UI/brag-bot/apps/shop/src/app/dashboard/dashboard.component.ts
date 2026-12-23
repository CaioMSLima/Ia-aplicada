import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BragService } from '../brag.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent {
  readonly service = inject(BragService);
  readonly prompt = signal('');

  async submit(event: Event) {
    event.preventDefault();
    if (await this.service.generateBrag(this.prompt())) {
      this.prompt.set('');
    }
  }
}
