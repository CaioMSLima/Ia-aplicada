import { Component, computed, signal } from '@angular/core';
import { Validators, FormControl } from '@angular/forms';
import { RouterModule } from '@angular/router';

const fields = [
  { key: 'name', label: 'Speaker name' },
  { key: 'email', label: 'Email address' },
  { key: 'title', label: 'Talk title' },
  { key: 'abstract', label: 'Abstract' },
] as const;

type Field = (typeof fields)[number]['key'];

@Component({
  imports: [RouterModule],
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly fields = fields;
  readonly values = signal({ name: '', email: '', title: '', abstract: '' });
  readonly sending = signal(false);
  protected readonly status = signal('');
  protected readonly touched = signal<Partial<Record<Field, boolean>>>({});
  protected readonly canSubmit = computed(
    () => !this.sending() && this.fields.every(({ key }) => !this.error(key)),
  );

  protected update(field: Field, value: string): void {
    this.values.update((values) => ({ ...values, [field]: value }));
  }

  protected touch(field: Field): void {
    this.touched.update((touched) => ({ ...touched, [field]: true }));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canSubmit()) return;

    this.sending.set(true);
    this.status.set('Simulating submission…');
    // Replace this delay with the CFP API request after merging the worktrees.
    await new Promise<void>((resolve) => setTimeout(resolve, 400));
    this.status.set('Simulated submission complete.');
    this.sending.set(false);
  }

  protected error(field: Field): string {
    const value = this.values()[field].trim();
    if (!value) return 'This field is required.';
    if (field === 'email' && Validators.email(new FormControl(value))) {
      return 'Enter a valid email address.';
    }
    return '';
  }
}
