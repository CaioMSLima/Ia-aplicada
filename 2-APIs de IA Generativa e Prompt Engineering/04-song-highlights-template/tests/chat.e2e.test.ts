import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { HumanMessage } from '@langchain/core/messages';
import { buildGraph } from '../src/graph/factory.ts';
import { unlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('Chat de Recomendação Musical - Testes E2E', () => {
  let graph: any;
  let memoryService: any;
  let preferencesService: any;
  const testDbPath = join(tmpdir(), `song-recommender-test-${process.pid}.db`);

  before(async () => {
    if (existsSync(testDbPath)) {
      unlinkSync(testDbPath);
    }

    const built = await buildGraph(testDbPath);
    graph = built.graph;
    memoryService = built.memoryService;
    preferencesService = built.preferencesServices;
  });

  after(async () => {
    await preferencesService?.close();
    if (existsSync(testDbPath)) {
      unlinkSync(testDbPath);
    }
  });

  // it('Deve extrair e salvar preferências do usuário', { timeout: 150_000 }, async () => {
  //   const testThreadId = `test-user-${Date.now()}`;
  //   const config = {
  //     configurable: { thread_id: testThreadId },
  //     context: { userId: testThreadId }
  //   };

  //   const response = await graph.invoke(
  //     {
  //       messages: [new HumanMessage('Oi! Meu nome é Alex e eu amo rock e metal')],
  //       userId: testThreadId,
  //     },
  //     config
  //   );

  //   assert.ok(response.messages.length > 0, 'Deve ter mensagens de resposta');

  //   const lastMessage = response.messages.at(-1);
  //   assert.equal(lastMessage._getType(), 'ai', 'Última mensagem deve ser da IA');

  //   const content = lastMessage.content.toLowerCase();
  //   assert.ok(
  //     content.includes('alex') || content.includes('rock') || content.includes('metal'),
  //     'Resposta deve reconhecer as preferências'
  //   );

  //   await new Promise(resolve => setTimeout(resolve, 500));

  //   const namespace = ['memories', testThreadId];
  //   const savedMemories = await memoryService.store.search(namespace, { limit: 10 });

  //   assert.ok(savedMemories.length > 0, 'Preferências devem estar salvas');

  //   const memoriesText = savedMemories.map((m: any) => m.value.data).join(' ');
  //   assert.ok(memoriesText.includes('Alex'), 'Nome deve estar salvo');
  // });

  // it('Deve manter múltiplas trocas e fazer sumarização', async () => {
  //   const testThreadId = `test-user-${Date.now()}`;
  //   const config = {
  //     configurable: { thread_id: testThreadId },
  //     context: { userId: testThreadId }
  //   };

  //   await graph.invoke(
  //     {
  //       messages: [new HumanMessage('Oi! Sou a Sarah e adoro indie e eletrônica')],
  //       userId: testThreadId,
  //     },
  //     config
  //   );

  //   const response2 = await graph.invoke(
  //     {
  //       messages: [new HumanMessage('Gosto especialmente de Tame Impala e Daft Punk')],
  //       userId: testThreadId,
  //     },
  //     config
  //   );

  //   await new Promise(resolve => setTimeout(resolve, 500));

  //   const namespace = ['memories', testThreadId];
  //   const savedMemories = await memoryService.store.search(namespace, { limit: 10 });

  //   assert.ok(savedMemories.length > 0, 'Memórias devem existir');

  //   const memoriesText = savedMemories.map((m: any) => m.value.data.toLowerCase()).join(' ');
  //   assert.ok(memoriesText.includes('sarah'), 'Nome deve estar salvo');
  //   assert.ok(
  //     memoriesText.includes('indie') || memoriesText.includes('eletrônica') || memoriesText.includes('electronic'),
  //     'Gêneros devem estar salvos'
  //   );
  // });

  // it('Deve recuperar contexto em nova sessão', async () => {
  //   const testThreadId = `test-user-${Date.now()}`;
  //   const config = {
  //     configurable: { thread_id: testThreadId },
  //     context: { userId: testThreadId }
  //   };

  //   await graph.invoke(
  //     {
  //       messages: [new HumanMessage('Meu nome é Marcus, tenho 28 anos e adoro jazz e blues')],
  //       userId: testThreadId,
  //     },
  //     config
  //   );

  //   await new Promise(resolve => setTimeout(resolve, 500));

  //   const namespace = ['memories', testThreadId];
  //   const savedMemories = await memoryService.store.search(namespace, { limit: 10 });

  //   assert.ok(savedMemories.length > 0, 'Deve recuperar informações básicas');

  //   const memoriesText = savedMemories.map((m: any) => m.value.data).join(' ');
  //   assert.ok(memoriesText.includes('Marcus'), 'Deve incluir nome');
  //   assert.ok(memoriesText.includes('28'), 'Deve incluir idade');
  //   assert.ok(
  //     memoriesText.toLowerCase().includes('jazz') ||
  //     memoriesText.toLowerCase().includes('blues'),
  //     'Deve incluir gêneros'
  //   );
  // });

  // it('Deve responder perguntas simples sem extrair preferências', async () => {
  //   const testThreadId = `test-user-${Date.now()}`;
  //   const config = {
  //     configurable: { thread_id: testThreadId },
  //     context: { userId: testThreadId }
  //   };

  //   const response = await graph.invoke(
  //     {
  //       messages: [new HumanMessage('Qual é sua música favorita?')],
  //       userId: testThreadId,
  //     },
  //     config
  //   );

  //   assert.ok(response.messages.length > 0, 'Deve ter resposta');
  // });

  it('Deve manter histórico da conversa', { timeout: 180_000 }, async () => {
    const testThreadId = `test-user-${Date.now()}`;
    const config = {
      configurable: { thread_id: testThreadId },
      context: { userId: testThreadId }
    };

    const turns = [
      'Oi, sou Caio, tenho 25 anos e gosto de bateria e saxofone',
      'Pode recomendar algo animado?',
      'Pode recomendar mais uma música?',
    ];

    let response: any;
    for (const [index, content] of turns.entries()) {
      const startedAt = Date.now();
      console.log(`Turno ${index + 1}/${turns.length}: enviando mensagem ao OpenRouter...`);
      response = await graph.invoke(
        {
          messages: [new HumanMessage(content)],
          userId: testThreadId,
        },
        config
      );
      console.log(`Turno ${index + 1}/${turns.length}: concluído em ${Date.now() - startedAt} ms`);
    }

    const lastMessage = response.messages.at(-1);
    assert.equal(lastMessage?._getType(), 'ai', 'Última mensagem deve ser da IA');
    assert.doesNotMatch(
      String(lastMessage?.content),
      /ocorreu um erro|tente novamente mais tarde/i,
      'A chamada ao modelo não deve retornar a mensagem de fallback de erro'
    );
  });
});
