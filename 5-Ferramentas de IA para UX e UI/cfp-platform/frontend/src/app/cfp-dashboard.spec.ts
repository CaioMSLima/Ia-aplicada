import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CfpDashboardComponent } from './cfp-dashboard';

describe('CfpDashboardComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CfpDashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  function openDashboard() {
    const fixture = TestBed.createComponent(CfpDashboardComponent);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const request = TestBed.inject(HttpTestingController).expectOne({
      method: 'GET',
      url: '/api/cfp/submissions',
    });
    return { fixture, view, request };
  }

  it('announces loading and an empty result', () => {
    const { fixture, view, request } = openDashboard();
    expect(view.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(view.querySelector('[role="status"]')?.textContent).toContain('Loading');
    request.flush([]);
    fixture.detectChanges();
    expect(view.querySelector('[role="status"]')?.textContent).toContain('No submissions yet.');
  });

  it('announces request failures', () => {
    const { fixture, view, request } = openDashboard();
    request.flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Could not load');
  });

  it('renders only the title, speaker name, and abstract from a proposal', () => {
    const { fixture, view, request } = openDashboard();
    request.flush([{
      title: 'Testing APIs',
      name: 'Ana Silva',
      abstract: 'Practical examples.',
      email: 'ana@example.com',
    }]);
    fixture.detectChanges();
    const item = view.querySelector('li');
    expect(item?.querySelector('h2')?.textContent).toBe('Testing APIs');
    expect(Array.from(item?.querySelectorAll('p') ?? [], (p) => p.textContent))
      .toEqual(['Ana Silva', 'Practical examples.']);
    expect(view.textContent).not.toContain('ana@example.com');
  });
});
