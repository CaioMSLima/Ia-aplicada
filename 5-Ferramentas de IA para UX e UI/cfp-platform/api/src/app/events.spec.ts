import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';

describe('/api/events', () => {
  let app: INestApplication;
  let url: string;
  const event = {
    name: 'Encontro',
    address: 'Rua A, 10',
    capacity: 30,
    date: '2030-05-20',
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    url = (await app.getUrl()) + '/api/events';
  });

  afterAll(async () => {
    await app?.close();
  });

  function submit(body: unknown) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('stores the accepted event', async () => {
    expect((await submit(event)).status).toBe(201);
    await expect((await fetch(url)).json()).resolves.toEqual([event]);
  });

  it.each([
    { name: '   ' },
    { address: undefined },
    { capacity: 0 },
    { capacity: 1.5 },
    { date: '2030-02-30' },
    { extra: true },
  ])('rejects invalid fields %j without storing the event', async (fields) => {
    const previous = await (await fetch(url)).json();
    expect((await submit({ ...event, ...fields })).status).toBe(400);
    await expect((await fetch(url)).json()).resolves.toEqual(previous);
  });
});
