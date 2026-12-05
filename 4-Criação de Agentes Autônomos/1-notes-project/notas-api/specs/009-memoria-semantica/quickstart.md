# Guia — Memória semântica

Implementado em 2026-10-27. Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [contratos](./contracts/README.md), [evidências](./validation.md).

## Preparar e verificar o modelo local

Na raiz da aplicação, com Node 22 e dependências instaladas:

~~~sh
npm install
npm run memory:prepare
npm run memory:check
npm run typecheck
npm test
~~~

O preparo baixa os pesos públicos fixados e os coloca em data/model-cache, ignorado pelo Git. A checagem usa local_files_only true e falha se o cache estiver ausente. O import/startup e o recall de usuário sem fatos não carregam pesos.

MEMORY_MODEL_CACHE substitui o cache por outro diretório. MEMORY_MODEL_OFFLINE=1 torna o embedder padrão offline. O script de preparo explicitamente permite download. Nenhuma chave de provedor é usada para embeddings e nenhum arquivo .env é lido.

## Registrar e consultar fatos programaticamente

Exemplo de uso em um módulo TypeScript na raiz da aplicação:

~~~ts
import { SqliteMemoryStore } from "./src/memory-store.js";

const memories = new SqliteMemoryStore(); // OPSPILOT_DB ou ./data/opspilot.db
try {
  const saved = await memories.remember("caio", "I enjoy jogging.");
  console.log(saved); // { id, stored }; duplicata > 0.92 retorna stored false
  console.log(await memories.recall("caio", "Running makes me happy."));
  console.log(await memories.forget("caio", saved.id)); // true uma vez
} finally {
  memories.close();
}
~~~

A composição de chat também expõe app.memories. Não há endpoint HTTP ou ferramenta LLM nova de gestão; o chat não chama remember automaticamente. Para integrar a outro fluxo, registre fatos pela API programática antes da consulta do chat.

recall usa produto escalar de vetores normalizados, filtra score >= 0.3 antes do top-3 e desempata por created_at/id. forget exige id e userId correspondentes. O banco inclui memories (id, user_id, fact, embedding, created_at) e memory_metadata para validar o espaço vetorial.

## Consultar no chat

Inicie o servidor com npm run dev. Para usar interpretação de memórias em linguagem natural, configure o modo LLM conforme o [README](../../README.md#modo-llm-com-openrouter). O modo local continua sendo interpretador de comandos.

~~~powershell
$primeira = Invoke-RestMethod -Uri "http://localhost:3000/chat" -Method Post -ContentType "application/json" -Body (@{
  userId = "caio"
  message = "Qual é minha preferência?"
} | ConvertTo-Json)

$segunda = Invoke-RestMethod -Uri "http://localhost:3000/chat" -Method Post -ContentType "application/json" -Body (@{
  userId = "caio"
  message = "Pode explicar melhor?"
  conversationId = $primeira.conversationId
} | ConvertTo-Json)

$segunda.answer
$segunda.metrics
~~~

userId é obrigatório, trim de 1–128 caracteres, case-sensitive, sem NUL. message/fact/query têm de 1–2000 caracteres após trim, sem NUL; quando há extração, mais de 512 tokens incluindo especiais é recusado sem truncamento silencioso. Mesmo userId recupera fatos em conversa nova; historyMessages continua limitado a 12 mensagens da conversa atual.

metrics.recalledMemories é de 0 a 3 e não aumenta historyMessages. No modo local indica contexto disponível, não compreensão semântica pelo interpretador. Mensagens persistidas conservam apenas o texto original. Um fato com ordem mutante não autoriza ferramenta.

## Erros e limites

Entrada inválida retorna 400; embedding indisponível 503 EMBEDDING_UNAVAILABLE; corrupção/Store/fingerprint 500 MEMORY_STORAGE_ERROR; prazo total incluindo recall 504 CHAT_TIMEOUT. Falha no recall não vira resposta sem memória e impede geração/ferramentas.

userId não é autenticação e não cria controle de propriedade de conversationId. forget não apaga mensagens antigas nem contexto de turno já iniciado. Embeddings são locais, mas os fatos recuperados são enviados ao provedor do chat no modo LLM.

A busca é linear pelas memórias daquele usuário. O modelo solicitado tem limitações fora do inglês. A fixture validada demonstra um caso semântico; não garante toda paráfrase nem qualidade universal em português.
