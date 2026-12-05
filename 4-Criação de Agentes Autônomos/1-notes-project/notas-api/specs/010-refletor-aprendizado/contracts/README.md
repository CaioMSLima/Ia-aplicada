# Contratos — Refletor de aprendizado

## HTTP

O contrato público permanece `POST /chat`:

```json
{ "userId": "caio", "message": "Prefiro alertas críticos primeiro" }
```

A resposta não espera nem confirma aprendizado. Não existe `POST /memories`.

## Provedor estruturado

Requisição sem tools, não streaming, com JSON Schema estrito para exatamente `hasLearning` e `fact`. A resposta textual deve ser JSON e passar pelo schema Zod local. Qualquer campo extra, combinação contraditória ou tool call é inválido.

## Supervisor

Interface planejada:

```ts
interface LearningSupervisor {
  schedule(input: { userId: string; message: string }): boolean;
  invalidate(userId: string): void;
  drain(): Promise<void>;
  close(): Promise<void>;
}
```

`schedule=false` indica desabilitado, fechado, inelegível ou saturado; não altera a resposta do chat.

## Consolidação

Ao atingir 10 memórias, a 11ª candidata aciona consolidação estruturada. A Store deve oferecer operação atômica vinculada ao usuário para substituir dois ou mais IDs próprios por um resumo validado. Se não houver merge seguro, mantém as 10 anteriores e não grava a candidata.

## Esquecimento

Tool LLM: `forget_preference({ memoryId })`. `userId` nunca é argumento. Só uma intenção explícita atual e um alvo próprio único autorizam a execução.
