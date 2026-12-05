# Pesquisa — Agente com LLM e ferramentas

Data: 2026-10-26. Referências: [plano](./plan.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [exemplo](./example.ts), [spec](./spec.md).

## Fontes atuais

O skill Context7 foi lido. Resolve-library-id foi executado para OpenRouter, Zod e Node.js; depois foram feitas consultas separadas sobre protocolo de ferramentas, conversão de schemas e cancelamento.

| ID escolhido | Justificativa | Fonte primária |
| --- | --- | --- |
| /websites/openrouter_ai | Site oficial, ampla cobertura e tool calling REST | [Tool calling](https://openrouter.ai/docs/guides/features/tool-calling) |
| /colinhacks/zod | Repositório oficial e Zod 4 já instalado | [JSON Schema](https://github.com/colinhacks/zod/blob/main/packages/docs/content/json-schema.mdx) |
| /nodejs/node/v22_20_0 | Versão do major exigido e repositório oficial | [Globals](https://github.com/nodejs/node/blob/v22.20.0/doc/api/globals.md) |

Context7 confirmou endpoint/auth, correlação tool_call_id e conversão io input. A busca Node retornou exemplos de cancelamento em APIs vizinhas, não todos os detalhes de fetch/AbortSignal.any. A página oficial OpenRouter foi aberta como complemento, confirmando reenvio de tools em cada rodada. A tentativa web da página globals do Node falhou; a compatibilidade do código final deve ser confirmada no Node 22, sem inferir validação executável.

## Decisões

- Transporte nativo fetch e REST: evita novas dependências e incompatibilidade de SDKs com Zod. Alternativa LangChain/LangGraph segue válida para workflows futuros, mas não necessária para este loop.
- z.toJSONSchema com io input e draft-07: schemas existentes têm defaults; anunciar saída tornaria campos opcionais aparentemente obrigatórios. Não substituir schemas não representáveis por any; falhar na composição.
- Endpoint fixo e sem redirects/retries: manter credencial no destino previsto e evitar replay de operações.
- Loop explícito com budgets: permite testar quando chamadas e efeitos começam e garantir que abort não dispare mutações tardias.
- Política determinística de mutação: extrair intenção atual local e restringir serviço/severidade/ID; não delegar autorização ao modelo.
- Trace de execução, não pensamentos privados: suficiente para observar ferramentas e erros.
- Contexto transitório só no turno: histórico persistido permanece user/assistant da feature 007.
- Configuração ausente mantém local; injeção explícita evita ler ambiente nos testes.

## Evidência offline

[example.ts](./example.ts) usa somente APIs já existentes. Executado com node --import tsx e exit 0. Confirmou serialização dos sete schemas atuais, status default não obrigatório na entrada e histórico + mensagem atual sem duplicação. Não chama OpenRouter ou status público e usa Store operacional :memory:.

Uma sondagem inicial via node -e falhou por remoção de aspas no PowerShell, sem executar imports. Foi substituída pelo exemplo em arquivo e validada com sucesso. Nenhuma alteração no código de aplicação foi necessária.

## Histórico

- Especificação: escopo OpenRouter + ferramentas, sem memória semântica/reflexão.
- Planejamento: escolha REST nativo, contrato do protocolo, execução conservadora e cancelamento detalhados.
- Disponibilidade: sandbox falha com helper_unknown_error; leitura/comandos escalados autorizados funcionam. Git mostrou alterações anteriores das features 007/008 e exemplo da 002; preservadas.
- Revisões humanas continuam pendentes; não houve teste real com modelo ou chamada paga.

## Lacunas

O usuário precisará escolher um modelo que suporte ferramentas e configurar ambiente antes do smoke. provider.require_parameters foi confirmado na [documentação oficial de roteamento](https://openrouter.ai/docs/guides/routing/provider-selection): restringe rotas a provedores que suportam os parâmetros enviados. Incluir fixture do request; não tratar roteamento como garantia de comportamento do modelo. A versão local é Node 24.16.0, não evidência de execução em Node 22.

## Implementação — 2026-10-26

Transporte REST/fetch, registro de sete tools, política de mutação, loop e cancelamento implementados sem novas dependências. Typecheck e exemplo offline passaram. A primeira regressão corrigiu um teste que presumiu auth inexistente; o cadastro atual já contém auth, sem modificação do seed nesta feature.

A tentativa npm exec node@22 ainda selecionou o Node 24. Foi obtida distribuição oficial portátil Node 22.20.0, com SHA-256 conferido em SHASUMS256.txt. A execução identificou três expectativas antigas de stderr incompatíveis com o aviso experimental SQLite: testes agora removem somente esse aviso conhecido ou identificam stack por linha ancorada. Um teste específico garante que outros avisos/erros continuam visíveis. Isso não suprime warnings de produção.

A qualidade de um modelo real e a configuração do usuário continuam não verificadas. Revisões humanas não foram marcadas.
