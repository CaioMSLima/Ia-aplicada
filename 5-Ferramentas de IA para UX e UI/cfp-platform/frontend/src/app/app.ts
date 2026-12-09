import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Validators, FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import type { SpeakerDTO } from '@cfp/shared-types';
import { firstValueFrom } from 'rxjs';

const fields = [
  { key: 'name', label: 'Speaker name' },
  { key: 'email', label: 'Email address' },
  { key: 'title', label: 'Talk title' },
  { key: 'abstract', label: 'Abstract' },
] as const;

type Field = (typeof fields)[number]['key'];

@Component({
  selector: 'app-cfp-form',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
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

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canSubmit()) return;

    this.sending.set(true);
    this.status.set('Submitting proposal…');
    const { name, email, title, abstract } = this.values();
    const proposal: SpeakerDTO = {
      name: name.trim(),
      email: email.trim(),
      title: title.trim(),
      abstract: abstract.trim(),
    };

    try {
      try {
        await firstValueFrom(this.http.post('/api/cfp/submissions', proposal));
      } catch {
        this.status.set('Could not submit the proposal. Please try again.');
        return;
      }

      if (this.destroyRef.destroyed) return;
      this.status.set('Proposal submitted successfully.');
      await new Promise<void>((resolve) => setTimeout(resolve, 2000));
      if (!this.destroyRef.destroyed) await this.router.navigateByUrl('/dashboard');
    } catch {
      this.status.set('Proposal submitted successfully, but the dashboard could not open.');
    } finally {
      this.sending.set(false);
    }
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
