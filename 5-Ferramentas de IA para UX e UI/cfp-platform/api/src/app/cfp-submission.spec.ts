import { BadRequestException, INestApplication } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import { SpeakerDTO } from '@cfp/shared-types';
import { AppController } from './app.controller';
import { AppModule } from './app.module';

const proposal = {
  name: 'Ana Silva',
  email: 'ana@example.com',
  title: 'Testing APIs',
  abstract: 'Practical examples of API testing.',
};

describe('CFP submission validation', () => {
  const [body] = Object.values<{ pipes: import('@nestjs/common').ValidationPipe[] }>(
    Reflect.getMetadata(ROUTE_ARGS_METADATA, AppController, 'submitProposal'),
  );
  const [pipe] = body.pipes;
  const metadata = { type: 'body' as const, metatype: SpeakerDTO };

  it('transforms a valid body into the shared DTO', async () => {
    await expect(pipe.transform(proposal, metadata)).resolves.toBeInstanceOf(SpeakerDTO);
  });

  it.each([
    { ...proposal, name: undefined },
    { ...proposal, title: 123 },
    { ...proposal, email: 'invalid' },
    { ...proposal, extra: true },
  ])('rejects an invalid body with HTTP 400', async (payload) => {
    await expect(pipe.transform(payload, metadata)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('POST /api/cfp/submissions', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
  });

  async function submit(payload: unknown) {
    return fetch(`${await app.getUrl()}/api/cfp/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  it('lists only accepted proposals in submission order', async () => {
    const url = `${await app.getUrl()}/api/cfp/submissions`;
    const initial = await fetch(url);
    expect(initial.status).toBe(200);
    await expect(initial.json()).resolves.toEqual([]);

    const response = await submit(proposal);
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ received: true });

    expect((await submit({ ...proposal, email: 'invalid' })).status).toBe(400);
    const second = { ...proposal, title: 'Second talk' };
    expect((await submit(second)).status).toBe(201);
    const list = await fetch(url);
    expect(list.status).toBe(200);
    await expect(list.json()).resolves.toEqual([proposal, second]);
  });

  it('rejects a proposal with an extra property', async () => {
    const response = await submit({ ...proposal, extra: true });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      message: expect.arrayContaining(['property extra should not exist']),
    });
  });
});
