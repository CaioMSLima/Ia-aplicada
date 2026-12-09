import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type { SpeakerDTO } from '@cfp/shared-types';

@Component({
  selector: 'app-cfp-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main>
      <h1>Talk submissions</h1>
      <a class="cfp-action back-link" routerLink="/">Back to form</a>
      @switch (state()) {
        @case ('loading') { <p role="status">Loading submissions…</p> }
        @case ('error') { <p role="alert">Could not load submissions.</p> }
        @case ('ready') {
          @if (proposals().length === 0) {
            <p role="status">No submissions yet.</p>
          } @else {
            <ul>
              @for (proposal of proposals(); track $index) {
                <li>
                  <h2>{{ proposal.title }}</h2>
                  <p>{{ proposal.name }}</p>
                  <p class="abstract">{{ proposal.abstract }}</p>
                </li>
              }
            </ul>
          }
        }
      }
    </main>
  `,
  styles: `
    :host { display: block; padding-inline: 1rem; }
    main {
      max-inline-size: 64rem;
      margin: clamp(1rem, 6vw, 5rem) auto;
      padding: var(--cfp-panel-padding);
      background: var(--cfp-surface);
      border: 1px solid var(--cfp-border);
      border-radius: 1rem;
      box-sizing: border-box;
    }
    h1 { margin: 0; font-size: var(--cfp-heading-size); line-height: 1.06; }
    .back-link {
      display: inline-block;
      margin-block-start: 1rem;
      text-decoration: none;
    }
    ul { display: grid; gap: 1.25rem; padding: 0; list-style: none; }
    li {
      overflow-wrap: anywhere;
      padding: 1.25rem;
      border: 1px solid var(--cfp-border);
      border-radius: 0.5rem;
    }
    h2, li p { margin: 0; }
    li p { margin-block-start: 0.5rem; }
    .abstract { white-space: pre-wrap; }
    [role='alert'] { color: #a61b29; }
  `,
})
export class CfpDashboardComponent {
  protected readonly proposals = signal<SpeakerDTO[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    inject(HttpClient).get<SpeakerDTO[]>('/api/cfp/submissions')
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (proposals) => {
          this.proposals.set(proposals);
          this.state.set('ready');
        },
        error: () => this.state.set('error'),
      });
  }
}
