import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

const url = '/api/cfp/submissions';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: 'dashboard', component: App }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('starts empty and enables submission only with valid values', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const button = compiled.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(fixture.componentInstance.values()).toEqual({
      name: '', email: '', title: '', abstract: '',
    });
    expect(fixture.componentInstance.sending()).toBe(false);
    expect(button.disabled).toBe(true);
    await fixture.componentInstance.submit(new Event('submit', { cancelable: true }));
    http.expectNone(url);

    const fields = { name: 'Ada Silva', email: 'inválido', title: 'Angular', abstract: 'Uma palestra sobre Signals' };
    for (const [id, value] of Object.entries(fields)) {
      const control = compiled.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)!;
      control.value = value;
      control.dispatchEvent(new Event('input'));
    }
    const email = compiled.querySelector<HTMLInputElement>('#email')!;
    email.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
    expect(email.labels?.[0].textContent).toBe('Email address');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe('email-error');
    expect(compiled.querySelector('#email-error')?.textContent).toContain('Enter a valid email address.');

    email.value = 'ada@example.com';
    email.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(email.hasAttribute('aria-describedby')).toBe(false);
    expect(button.disabled).toBe(false);

    const submission = fixture.componentInstance.submit(new Event('submit', { cancelable: true }));
    await fixture.componentInstance.submit(new Event('submit', { cancelable: true }));
    const request = http.expectOne({ method: 'POST', url });
    expect(request.request.body).toEqual({ ...fields, email: 'ada@example.com' });
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
    expect(compiled.querySelector('[role="status"]')?.textContent).toContain('Submitting proposal');

    const router = TestBed.inject(Router);
    const values = fixture.componentInstance.values();
    request.flush(null, { status: 500, statusText: 'Server Error' });
    await submission;
    await fixture.whenStable();
    expect(fixture.componentInstance.values()).toEqual(values);
    expect(button.disabled).toBe(false);
    expect(compiled.querySelector('[role="status"]')?.textContent).toContain('Could not submit the proposal');
    expect(router.url).toBe('/');

    const retry = fixture.componentInstance.submit(new Event('submit', { cancelable: true }));
    http.expectOne({ method: 'POST', url }).flush({ received: true }, { status: 201, statusText: 'Created' });
    await Promise.resolve();
    await fixture.whenStable();
    expect(compiled.querySelector('[role="status"]')?.textContent).toContain('Proposal submitted successfully.');
    expect(button.disabled).toBe(true);
    expect(router.url).toBe('/');
    await retry;
    expect(router.url).toBe('/dashboard');
  });
});
