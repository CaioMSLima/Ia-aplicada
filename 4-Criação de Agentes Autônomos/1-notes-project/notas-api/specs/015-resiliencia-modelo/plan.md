# Plano — Resiliência de modelo

Data: 2026-11-01.
Status: desenho implementado por /speckit.implement em 2026-11-01, sob P-1; Q-1 e revisões humanas continuam pendentes. As seções de planejamento preservam o histórico do desenho; o registro abaixo descreve sua concretização. Ver [validação](./validation.md).

Referências: [especificação](./spec.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [validação](./quickstart.md), [tarefas para revisão](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## 1. Escopo e invariantes

Aplicar a recuperação às inferências síncronas de roteador, react, planExecute, executarPlano, reflect e revisar. Sob P-1, resumo, aprendizado, embeddings e HTTP de ferramentas mantêm políticas próprias. O comando de planejamento permite preparar este desenho; não confirma Q-1 nem registra revisão humana.

A unidade repetível é uma inferência sobre um snapshot imutável. Preparação de contexto, autorização e ferramentas ficam fora dela. Nova inferência começa no primário, mesmo se uma anterior usou reserva. Preservar os tetos atuais: dez envios LLM, vinte chamadas de ferramentas e 180 segundos por turno, respeitando limites menores injetados.

## 2. Política proposta

| Decisão | Comportamento |
| --- | --- |
| Primário | Até duas tentativas físicas: inicial e um retry elegível. |
| Espera | 500 ms antes do único retry, sem jitter, usando agendador injetável e cancelável do turno. Sem espera antes da reserva. |
| Reserva | Opcional, distinta, uma tentativa; sem retry próprio ou retorno ao primário nessa inferência. |
| Composição | Primário com withRetry, depois withFallbacks([reserva]); sem retry externo do conjunto. |
| Classificação | Transitória: retry e reserva. Saída inválida/capacidade específica: reserva direta. Terminal: nenhum novo envio. Tabela em [contratos](./contracts/README.md). |
| Sucesso | Transporte, protocolo e validação da operação concluídos dentro da tentativa. Parsed null, final vazio e plano inválido falham antes de declarar sucesso. |
| Esgotamento | ModelUnavailableError, código MODEL_UNAVAILABLE, HTTP 503, inclusive sem reserva. |
| Identidade | metrics.modelUsed identifica a geração final: ID efetivo validado, ou ID configurado da tentativa aceita. Local usa null. |

Não garantir três envios por inferência: orçamento, cancelamento ou classificação podem encerrar antes. Não criar variáveis adicionais de retry nesta feature.

### Limitação da biblioteca e adaptação

O core 1.3.2 instalado aceita stopAfterAttempt/onFailedAttempt, mas RunnableRetry usa backoff aleatório interno e não encaminha o signal ao temporizador. Sua API não permite configurar os 500 ms. Não apresentar opções de retry de nó/middleware como opções desse Runnable.

Planejar um adaptador interno na futura fábrica `src/llm/model.ts`: um Runnable de tentativa especializa withRetry para construir uma especialização tipada de RunnableRetry. Ela substitui somente a invocação usada pelo chat por um loop limitado, com a espera do turno; preserva contrato público, signal e composição com withFallbacks do core. Não chamar o loop interno padrão, importar p-retry privado, editar node_modules ou acumular um segundo retry. A fábrica expõe somente invocação individual, sem batch/stream.

A primeira etapa da implementação deve validar essa extensão com typecheck e teste de caracterização sobre as versões fixadas. Se a superfície de extensão não a sustentar, revisar esta decisão antes de integrar; não adotar defaults silenciosamente. A inspeção estática não prova executabilidade.

WithFallbacks captura erros sem filtro e, quando tudo falha, devolve o primeiro erro. Manter registro por inferência e guarda da reserva: consultar primeiro cancelamento/prazo/limite ou erro terminal registrado. Ao sair, escolher o erro pelo registro e pelo estado do turno, não apenas pela exceção devolvida pelo core.

## 3. Arquitetura

Fluxo: HTTP/CLI → ConversationChat → ProductionGraph → fábrica → adaptador de tentativa → transporte. Ferramentas continuam no nó próprio, por Service → Store. Domínio só contém tipos, schemas, decisões puras e erros.

1. Validar configuração normalizada com Zod antes de abrir recursos no servidor, CLI e composição direta. Modo local não exige campos LLM. Não ler .env ou registrar credenciais.
2. Centralizar a recuperação na nova fábrica `src/llm/model.ts`, recebendo construtor por ID/operação e contexto da inferência, sem modelo ativo global.
3. Manter geração via cliente HTTP nativo e roteador via ChatOpenAI + withStructuredOutput. Cada adaptador faz no máximo um envio; retries automáticos de SDK/transporte continuam zerados. Parsing e validação pertencem à tentativa.
4. Junto ao envio real, verificar turno, reservar chamada e medir payload serializado. Na reserva, emitir fallback nessa mesma seção síncrona, após admissão e antes do transporte. Nenhuma espera/trabalho assíncrono entre admissão e envio. Tentativa recusada não conta nem emite evento.
5. Finalizar o uso exatamente uma vez por envio, aceito ou inválido. Capturar usage válido mesmo se saída for rejeitada; envio sem usage válido torna total desconhecido. Validar operação antes de retornar sucesso.
6. Retornar valor e identidade ao grafo; integrar eventos causalmente e continuar o nó. Nenhum wrapper chama ferramenta, Store ou prepare.
7. Preservar erros específicos e traduzir somente esgotamento recuperável para 503. Projetar diagnóstico seguro; confirmar mensagens apenas após resultado final válido.

### Isolamento e trace

Contexto por turno e registro por inferência: contador sequencial, nó, snapshot, tentativas e eventos. Nenhum campo mutável em cliente compartilhado ou variável de módulo. Evento fechado no [modelo de dados](./data-model.md).

Como uma exceção pode impedir o delta de estado de um nó, manter coletor de fallback independente do sucesso do nó. No sucesso, integrar pelo ponto causal; na falha, copiar somente esses eventos ao diagnóstico. Uma camada é dona da emissão. Não duplicar emissão entre SDK/grafo nem concatenar novamente todo o coletor em cada delta de Annotation.

## 4. Arquivos afetados na implementação

Os caminhos novos são propostas, não arquivos criados nesta fase.

| Área | Arquivos | Alteração |
| --- | --- | --- |
| Domínio | [llm.ts](../../src/domain/llm.ts); novo `src/domain/model-resilience.ts` | Evento, identidade, diagnóstico, erro de esgotamento e classificação pura; sem I/O. |
| Configuração | [config.ts](../../src/llm/config.ts), [index.ts](../../src/index.ts), [chat-cli.ts](../../src/chat-cli.ts) | Reserva opcional, validação Zod, snapshot de ambiente e preflight antes de recursos. |
| Fábrica | Novo `src/llm/model.ts`; eventual auxiliar interno | Retry limitado, guarda de reserva e registro por inferência. |
| Tentativa | [model-client.ts](../../src/llm/model-client.ts), [openrouter-client.ts](../../src/llm/openrouter-client.ts), [route-model.ts](../../src/llm/route-model.ts) | Identidade, falha classificável e hooks de envio/uso; schema dentro da tentativa. |
| Composição | [chat-application.ts](../../src/chat-application.ts) | Fábrica para grafo; clientes auxiliares separados; injeção por modelo para fakes. |
| Orçamento | [chat-execution.ts](../../src/service/chat-execution.ts), [tokens.ts](../../src/context/tokens.ts) | Espera cancelável, admissão física e finalização única de usage. |
| Grafo | [chat-router.ts](../../src/service/chat-router.ts), [production-GraniteSpeechProcessor.ts](../../src/graph/production-GraniteSpeechProcessor.ts) | Retirar contagem lógica duplicada, passar nó/contexto, associar identidade à resposta e ordenar trace. |
| Resultado | [chat-contracts.ts](../../src/service/chat-contracts.ts), [conversation-chat.ts](../../src/service/conversation-chat.ts), [local-chat-responder.ts](../../src/service/local-chat-responder.ts) | Resultado identificado, null local, diagnóstico sem append em falha. |
| Bordas | [chat-metrics.ts](../../src/chat-metrics.ts), [errors.ts](../../src/http/errors.ts), [chat-cli.ts](../../src/chat-cli.ts), [README](../../README.md) | Whitelist de modelUsed, 503/diagnóstico seguro e documentação. |

Preservar hooks legados de clientes sem reserva por adaptação. Para reserva, prever injeção explícita de construtor por modelo: não fingir que cliente opaco consegue trocar seu ID. Combinação de hooks legados com reserva sem dependências suficientes deve falhar antes de I/O, sem rede inesperada. Verificar assinatura exata com testes existentes na implementação.

## 5. Compatibilidade

- /chat mantém entrada e strategy opcional. Override evita inferência de roteamento; fallback não muda strategy ou routeReason.
- React/executarPlano associam identidade à resposta final. Plano não é resposta. Em reflect, revisar substitui texto e identidade do rascunho; resposta apenas publica a identidade associada.
- Schema/protocolo puro da saída entra na tentativa. IDs já usados em inferências anteriores, autorização, argumentos/execução de ferramenta e Store seguem suas políticas e não disparam recuperação de modelo.
- Contagem/estimativa migra para a fronteira física sem duplicação. Medir também o schema realmente serializado pelo SDK em cada envio; não recalcular contexto/pruning por retry.
- Resumo/aprendizado mantêm clientes/políticas separados; não transformar seus erros em 503 por esta feature.
- Preservar fechamento de recursos/respostas tardias: abort impede novos envios mesmo se dependência ignorar signal.
- Sem tabela, migração, endpoint, preferência persistida ou mudança na topologia.

## 6. Testes e dependências

Node:test via tsx em Node 22, transportes/construtores/relógio fake, sem chave/rede/sleep real. Matriz em [quickstart](./quickstart.md). Não adicionar pacote ou atualizar dependências: core 1.3.2, langgraph 1.6.0 e openai 1.8.0 já estão fixados.

Ordem técnica para a próxima fase: caracterização/adaptador → tipos/configuração → tentativas de um envio → fábrica/orçamento → grafo/identidade/trace → HTTP/CLI → regressões/documentação. Esta sequência não define nem marca tarefas executadas. Rodar typecheck e suíte do manifesto na implementação, verificando uso efetivo de Node 22.

## 7. Riscos e pendências

| Risco | Resposta |
| --- | --- |
| Extensão de retry incompatível | Gate tipado/executável inicial; revisar antes de integrar. |
| Primeiro erro ocultar limite posterior | Registro por inferência, guarda e precedência na saída. |
| Sanitização perder status/código | Classificar antes da tradução pública; sem regex em mensagem livre. |
| Trace perdido/duplicado | Coletor por turno, um emissor por envio e teste causal. |
| Alias sem ID efetivo | Publicar configurado e documentar limitação; sem backend inventado. |
| Recuperação consumir teto | Manter 422/504 e limites; não ampliar orçamento. |
| Auxiliares herdarem política | Instâncias separadas e testes de composição. |
| Mutação anterior à falha | Preservar observação/flag consumida; sem replay ou rollback prometido. |

Pendentes: Q-1, revisão da spec/P-1 a P-4 e do plano, incluindo duas tentativas/500 ms, extensão de Runnable e diagnóstico aditivo. Não marcar aprovação humana automaticamente.

## 8. Registro

Complementos preparados como propostas. Nenhum código de aplicação alterado ou teste da feature executado nesta fase. Não criar example.ts enquanto a API futura não for implementada e validável. Em 2026-11-01, após /speckit.task, a lista de 24 tarefas foi preparada para revisão, sem execução ou aprovação humana presumida; ver [tarefas](./tasks.md).

## 9. Registro da implementação — 2026-11-01

A autorização /speckit.implement substituiu a espera operacional de H-1/H-2/A-1 para executar a feature; não marcou revisões humanas. P-1 permaneceu a base de trabalho.

- [TurnAttempt/TurnRetry](../../src/llm/turn-retry.ts) concretizam a extensão pública de RunnableRetry, sem timer interno concorrente, p-retry privado ou pacote novo. Prova tipada e teste com relógio fake verificam a composição real e cancelamento.
- [TurnModel](../../src/llm/model.ts) é a fábrica por turno/inferência; [ModelSet/ModelAdapterFactory](../../src/llm/model.ts) selecionam adaptadores por ID. A opção modelFactory é a fonte dos adaptadores do grafo quando informada; modelClient permanece utilizável pelos auxiliares. Sem fábrica, hooks legados continuam primários; com reserva exigem fábrica explícita.
- [AttemptObserver](../../src/llm/model-client.ts) admite/mede o envio real; a fábrica finaliza usage uma vez em finally e usa o ContextMeter existente. O fallback está no ChatExecution do turno; deltas dos nós incorporam somente os eventos daquela inferência.
- [Domínio](../../src/domain/model-resilience.ts) contém schemas/descritores puros; classes e projeção segura de diagnóstico estão em [llm.ts](../../src/domain/llm.ts). WeakMap guarda somente projeções validadas para erros conhecidos, sem propriedades em exceções de terceiros.
- ID efetivo e usage são extraídos independentemente do payload HTTP validado, inclusive antes de o SDK validar schema. O SDK pode lançar $ZodError antes de devolver parsed; esse erro de saída também aciona a mesma política. Não usar ID de configuração do SDK como prova de ID efetivo.
- Capacidades não ganham catálogo fictício: 400/404 desconhecidos são terminais, conforme a pesquisa. Motivos model_unavailable/unsupported_capability ficam reservados no schema, sem emissão por heurística. Falhas opacas de adaptadores preservam tradução sanitizada terminal 502 por compatibilidade; erros fora da fronteira do modelo mantêm a tradução existente.
- O grafo integra as seis origens reais, preserva efeitos e associa identidade à resposta candidata/revisão final. HTTP e CLI projetam diagnóstico de fallback para esgotamento e erros conhecidos de inferência/prazo/limite/cancelamento, sem forçar resposta em transporte encerrado.

Testes e comandos finais são registrados em [validation.md](./validation.md). Nenhum branch/commit/deploy foi solicitado ou criado. O rascunho preexistente da feature 002 não foi alterado.
