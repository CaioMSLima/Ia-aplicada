# Pesquisa e decisões — Feature 011

Data: 2026-10-30. Referências: [plano](./plan.md), [especificação](./spec.md).

## Evidência local

Inspeção realizada na especificação e no planejamento: package.json não declara LangChain; ModelClient retorna somente final/tools sem usage; OpenRouterClient usa fetch em chat/completions com stream false; LlmChatStrategy possui ciclo de ferramentas e métricas de chamadas/latência; ConversationChat junta métricas e limita histórico a 12 mensagens. A rota HTTP delega ao serviço. LocalChatResponder usa o interpretador local. Scripts de memória existem, mas conversa-longa.sh não foi localizado.

Consolidar essa evidência não significa validar comportamento implementado da feature 011. Nenhuma credencial ou arquivo .env foi lido.

## Fontes documentais

Pesquisa anterior via Context7, reaproveitada: [LangChain — mensagens](https://docs.langchain.com/oss/javascript/langchain/messages) e [OpenRouter no LangChain](https://docs.langchain.com/oss/javascript/integrations/chat/openrouter) descrevem usage_metadata.input_tokens em AIMessage; metadados podem estar ausentes.

Pesquisa nova do planejamento via Context7, após resolve-library-id de OpenRouter e seleção de `/websites/openrouter_ai`: [Usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting) informa retorno automático de usage na resposta completa sem streaming, sem parâmetros extras. [API overview](https://openrouter.ai/docs/api_reference/overview) documenta usage.prompt_tokens com tokenizer nativo e detalhes separados. Logo, o cliente atual pode fornecer a contagem requerida sem consulta adicional nem novo SDK.

Essa evidência justifica a proposta OpenRouter direto; não resolve a intenção do usuário ao mencionar LangChain. A tolerância a usage ausente/malformado é defesa de contrato para fakes/provedores e não afirma que a documentação promete omissão normal.

## Alternativas e decisões propostas

1. **OpenRouter direto:** recomendado pelo menor escopo e integração já existente. **LangChain:** somente após confirmação, exige revisar dependências e adaptar ModelClient; sem migração automática.
2. **Estimativa JSON por mensagem:** reproduzível, inclui estrutura enviada; arredondamento individual evita depender de concatenação artificial. **Somente conteúdo:** mais simples, mas ignora argumentos e metadados das tool calls. **Tokenizer local:** fora de escopo.
3. **Soma por turno:** acompanha consumo de todas as chamadas. **Última chamada:** mede janela final, mas omite custo das chamadas anteriores e não cumpre RF-3.
4. **Null em cobertura incompleta:** evita total parcial apresentado como real. Não fazer fallback heurístico no mesmo campo.
5. **Bash + curl + Node:** reutiliza runtime do projeto para JSON; evita jq adicional, mas exige ambiente Bash no Windows.

## Pendências

- Confirmar integração pretendida e propostas semânticas da especificação.
- Revisar exceção de estratégias legadas sem breakdown antes de fechar tarefas.
- Verificar disponibilidade de Bash/curl e porta configurada quando implementar o script.
- Nenhum benchmark real ou chamada paga realizado; testes e typecheck são validações futuras da implementação.

## Resultado da implementação — 2026-10-30

Comando explícito de implementação recebido. Adotada a proposta OpenRouter direto, sem migração, como suposição informada; confirmação específica de LangChain continua sem resposta. Metadados inválidos produzem null sem invalidar resposta. A compatibilidade legada proposta foi implementada com null no serviço; estimativas padrão completas continuam obrigatórias nas estratégias de produção.

O script usa helper Node ESM com Zod para validação e serialização segura, sem jq ou novas dependências. Git Bash, curl e Node estavam disponíveis. Testes automatizados validaram sucesso, continuidade de conversa, null/zero, erros HTTP/conexão, JSON/contrato inválido e limpeza dos temporários. npm test: 202 passaram, zero falhas/ignorados; npm run typecheck: passou. O teste preexistente da porta ocupada tinha expectativa antiga e foi atualizado para conferir diagnóstico atual e comando de recuperação. Sem alteração da mensagem da aplicação.

Não foram executadas chamadas reais ao provedor nem testes de qualidade de modelo. Revisão humana final não foi marcada.
