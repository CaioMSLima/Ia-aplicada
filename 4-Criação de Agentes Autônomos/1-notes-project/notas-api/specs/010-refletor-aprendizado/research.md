# Pesquisa — Refletor de aprendizado

Data: 2026-10-29. Status: preparada; implementação não iniciada.

## OpenRouter

A documentação oficial consultada via Context7 (`/openrouterteam/docs`) descreve saída estruturada no endpoint Chat Completions por `response_format` com `type: "json_schema"`, `json_schema.strict: true`, schema com campos obrigatórios e `additionalProperties: false`. O recurso funciona com `fetch`, portanto não exige o SDK.

A própria documentação alerta que a execução estrita varia por provedor/modelo. Decisão: manter `provider.require_parameters: true`, usar modelo configurado e validar novamente com Zod. Resposta incompatível falha fechada, sem fallback para parse permissivo e sem `remember`.

Fonte primária: `guides/features/structured-outputs.mdx` do repositório oficial `openrouterteam/docs`.

## Estado local

`ModelClient.complete` hoje aceita mensagens e tools, e `OpenRouterClient` sempre envia `tool_choice: auto`. O refletor não deve reutilizar esse caminho com tools vazias de modo implícito. Uma operação estruturada explícita deixa o contrato testável e impede tool calls.

`ConversationChat` já possui o ponto seguro: somente depois da estratégia e do `append` o turno está concluído. `ChatApplication.close` atualmente fecha memória e conversa imediatamente; o supervisor precisa fechar antes dessas Stores.

`MemoryStore.remember/forget` já fornece dedup, validação e exclusão por `userId + id`; não haverá migração SQLite.

## Alternativas rejeitadas

- Regex como extrator único: insuficiente para linguagem natural, mas mantida como barreira de segurança/elegibilidade.
- Fire-and-forget direto em `ConversationChat`: permite rejeição não tratada e escrita após fechamento.
- Endpoint `/memories`: contradiz o objetivo natural e o escopo aprovado.
- Nova biblioteca de agentes ou SDK OpenRouter: aumenta superfície sem necessidade.
- Aprender no modo local automaticamente: exigiria heurística com promessa de compreensão que o interpretador local não possui.
