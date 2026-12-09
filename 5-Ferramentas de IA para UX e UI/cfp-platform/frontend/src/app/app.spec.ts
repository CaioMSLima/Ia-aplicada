import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('starts empty and enables submission only with valid values', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const button = compiled.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(fixture.componentInstance.values()).toEqual({
      name: '', email: '', title: '', abstract: '',
    });
    expect(fixture.componentInstance.sending()).toBe(false);
    expect(button.disabled).toBe(true);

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
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
    expect(compiled.querySelector('[role="status"]')?.textContent).toContain('Simulating submission');

    await submission;
    await fixture.whenStable();
    expect(button.disabled).toBe(false);
    expect(compiled.querySelector('[role="status"]')?.textContent).toContain('Simulated submission complete.');
  });
});
