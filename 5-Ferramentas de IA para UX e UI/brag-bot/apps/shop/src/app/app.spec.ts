import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appRoutes } from './app.routes';
import { BragService } from './brag.service';

describe('Brag Bot', () => {
  let http: HttpTestingController;
  let service: BragService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(BragService);
  });

  afterEach(() => http.verify());

  it('envia um único POST e abre o detalhe pelo UUID recebido', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(service.brags()).toEqual([]);
    expect(await service.generateBrag('  ')).toBe(false);
    const pending = service.generateBrag(' Teste ');
    expect(await service.generateBrag('Duplicado')).toBe(false);
    expect(service.loading()).toBe(true);
    const req = http.expectOne({ method: 'POST', url: '/api/brag' });
    expect(req.request.body).toEqual({ definition: 'Teste' });
    const result = {
      id: '7922748b-da96-4db9-b0e4-0132b2145696',
      title: 'Teste de integração',
      context: 'Validação do formulário',
      impact: 'Envio validado',
      metrics: 'Uma requisição',
      technologies: ['Angular'],
    };
    req.flush(result);
    expect(await pending).toBe(true);
    expect(service.loading()).toBe(false);
    expect(service.brags()).toEqual([result]);
    await harness.navigateByUrl('/detail/' + result.id);
    expect(harness.routeNativeElement?.textContent).toContain(result.title);
    await harness.navigateByUrl('/detail/inexistente');
    expect(harness.routeNativeElement?.textContent).toContain(
      'Conquista não encontrada',
    );
  });

  it('encerra o carregamento e preserva a lista em caso de erro', async () => {
    const pending = service.generateBrag('Teste');
    http
      .expectOne('/api/brag')
      .flush(null, { status: 500, statusText: 'Erro' });
    expect(await pending).toBe(false);
    expect(service.loading()).toBe(false);
    expect(service.error()).toBeTruthy();
    expect(service.brags()).toEqual([]);
  });
});
