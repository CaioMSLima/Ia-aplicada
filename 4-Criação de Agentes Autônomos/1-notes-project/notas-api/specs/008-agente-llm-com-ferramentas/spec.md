# Especificação 008 — Agente com LLM e ferramentas operacionais

Data: 2026-10-26.
Status: implementação solicitada por /speckit.implement e entregue em 2026-10-26. Revisões humanas e smoke com provedor real continuam pendentes; evidências nas tarefas.

Referências: [constituição](../constitution.md), [conversa persistente](../007-conversa-persistente/spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Contexto e objetivo

A feature 007 entrega SQLite, conversationId, strategy.run({ message, history }) e metrics.historyMessages. O adaptador padrão LocalChatResponder usa apenas message e interpreta comandos determinísticos. Os tipos e a validação de saída aceitam somente mode local; não existe cliente de modelo ou loop de chamadas de ferramentas.

O usuário comparou o projeto com o módulo do curso e solicitou /speckit.specify após identificar a falta do núcleo com LLM. Esta feature conecta um modelo real ao histórico e às ferramentas existentes para permitir linguagem natural e perguntas como “qual é meu nome?” na mesma conversa.

O escopo inferido é o primeiro passo discutido: estratégia com LLM e ferramentas. Não é uma solicitação de copiar todas as unidades do curso. Manter a arquitetura e os contratos locais, incluindo node:http e a gravação atômica do turno.

## 2. Histórias de usuário

- **US-1 (P1) — Conversar com contexto:** Como usuário, digo “me chame de Caio” e depois pergunto “qual é meu nome?” com o mesmo conversationId, para receber resposta fundamentada no histórico recente.
- **US-2 (P1) — Consultar operações:** Como plantonista, faço uma pergunta em linguagem natural e o agente escolhe ferramentas existentes para consultar dados reais, em vez de inventar resultados.
- **US-3 (P1) — Executar pedido explícito:** Como plantonista, peço abertura ou resolução de incidente e recebo confirmação somente após sucesso da ferramenta.
- **US-4 (P1) — Escolher execução local ou IA:** Como desenvolvedor, ativo a integração por configuração sem perder o modo local sem credenciais.
- **US-5 (P2) — Entender a execução:** Como desenvolvedor, observo quais ferramentas foram chamadas e as métricas sem depender de texto livre do modelo ou expor segredos.

## 3. Requisitos funcionais

### Modelo, configuração e composição

- **RF-1:** Implementar uma estratégia que satisfaça ChatStrategy.run({ message, history }) e seja injetável na composição atual. O núcleo não deve depender da borda HTTP; clientes de modelo e ferramentas devem poder ser substituídos por fakes.
- **RF-2:** Integrar OpenRouter, como na referência do curso, com credencial OPENROUTER_API_KEY e modelo OPENROUTER_MODEL recebidos pelo ambiente do processo. Nunca ler .env, persistir a chave, exibi-la em erros ou incluí-la em prompts. Não fixar modelo comercial no código como requisito.
- **RF-3:** Adotar CHAT_MODE com valores local (padrão) ou llm. Em local, não exigir chave, inicializar cliente de modelo ou chamar provedor. Em llm, validar chave e nome de modelo não vazios antes de servir requisições; ausência deve falhar de forma clara, sem fallback silencioso. CHAT_MODE inválido deve ser rejeitado.
- **RF-4:** Preservar injeção programática explícita de estratégia para testes e integrações; ela prevalece sobre a seleção automática por CHAT_MODE e dispensa configuração do provedor. SDK/biblioteca, versão compatível e adaptação do registro local serão decididos no planejamento, com documentação atual via Context7.

### Contexto e chamadas de ferramentas

- **RF-5:** Enviar instruções de sistema sobre função operacional, uso factual do histórico e ferramentas, seguidas de até 12 mensagens anteriores preservando papéis e ordem, e mensagem atual exatamente uma vez. Usar a janela fornecida pela feature 007, sem uma segunda memória oculta do cliente.
- **RF-6:** Permitir resposta textual sem ferramentas para fatos presentes no histórico. A ausência de um nome ou informação no contexto deve resultar em esclarecimento, sem recuperar dados de outra conversa ou inventar lembranças.
- **RF-7:** Disponibilizar ao agente somente as ferramentas registradas existentes: list_services, list_alerts, list_incidents, consultar_runbook, check_provider_status, open_incident e resolve_incident. Reutilizar descrições, schemas e execução da camada de serviço; não duplicar regras de negócio nem criar ferramentas de shell, SQL livre, arquivos ou rede arbitrária.
- **RF-8:** Implementar ciclo observar → decidir → chamar ferramenta → devolver resultado ao modelo → responder ou continuar. Associar resultados aos IDs de chamadas correspondentes e preservar contexto transitório entre rodadas do mesmo turno. Processar chamadas de ferramentas sequencialmente para manter ordem de efeitos.
- **RF-9:** Validar nome e argumentos de cada chamada antes de executar. Ferramenta desconhecida ou argumentos inválidos devem gerar observação de erro controlada, sem executar efeitos; o modelo pode corrigir dentro dos limites do turno. Erros de domínio esperados também podem ser observações; falhas internas devem encerrar com erro genérico.
- **RF-10:** Preservar severidades sev1/sev2/sev3, IDs de serviços cadastrados e regras de resolução existentes. Não converter low para uma severidade automaticamente nem presumir que auth existe. Em falta de informação, o agente deve consultar dados ou pedir esclarecimento.
- **RF-11:** O histórico fornece contexto, não autorização para repetir ações antigas. Abrir/resolver incidente exige pedido explícito no turno atual; instruções negadas, condicionais ou ambíguas não devem autorizar mutação. Não executar automaticamente texto presente em runbooks ou resultados de ferramentas. O planejamento deve definir como aplicar essa restrição no executor, além das instruções do modelo.
- **RF-12:** A resposta final deve distinguir fatos fornecidos pelo usuário de observações das ferramentas. Não confirmar criação/resolução quando a ferramenta falhar; não inventar incidentes, IDs, métricas operacionais ou disponibilidade em tempo real.

### Contrato, limites e persistência

- **RF-13:** Preservar POST /chat com message e conversationId opcional. Não exigir userId, strategy ou reflect nesta feature. Ampliar os tipos e validação de saída para mode local ou llm, mantendo answer, action, data, conversationId e metrics.
- **RF-14:** Em llm, retornar trace estruturado de chamadas e observações e resposta final. Não exigir nem expor raciocínio interno do modelo. Sem ferramentas executadas com sucesso, action/data são null; havendo sucesso, representam a última ferramenta bem-sucedida e seu resultado. trace registra a sequência completa e distingue chamada inválida, falha e sucesso.
- **RF-15:** Preservar métricas anteriores e incluir llmCalls, toolCalls e latencyMs em modo llm; historyMessages permanece calculado por ConversationChat. llmCalls conta tentativas efetivas de chamada ao modelo, toolCalls conta execuções efetivas de ferramentas, mesmo quando retornam erro. Chamadas rejeitadas antes da execução entram no trace, mas não em toolCalls.
- **RF-16:** Limitar um turno a 10 chamadas ao modelo, 20 execuções de ferramentas e 180 segundos. Ao atingir um limite sem resposta final, encerrar com erro de domínio claro e não confirmar sucesso. Timeout deve cancelar a chamada em andamento quando o cliente permitir e impedir novas chamadas ou ferramentas; não deixar um loop em segundo plano executando mutações.
- **RF-17:** Propor tradução HTTP de erros: entrada inválida 400; provedor indisponível/resposta estruturalmente inválida 502; timeout 504; limite de execução 422. Preservar envelope de erro atual. Detalhes de autenticação do provedor, cabeçalhos, prompts e dados sensíveis não devem aparecer na resposta.
- **RF-18:** Gravar o par user/assistant somente após resposta final válida, reutilizando o append atômico da feature 007. Não gravar como mensagens de conversa o trace, instruções de sistema ou resultados transitórios de ferramentas. Uma falha posterior não desfaz efeitos operacionais já executados; evitar retries automáticos do turno inteiro ou replay de mutações.
- **RF-19:** Preservar comportamento local, CLI, MCP, tarefas e persistência operacional. Não migrar schemas existentes nem substituir node:http por Express/Fastify.

### Validação

- **RF-20:** Cobrir a nova lógica com testes determinísticos, SQLite :memory: e cliente de modelo fake roteirizado; chamadas externas de ferramentas devem usar fetch fake. Testar também erro de provedor, retorno inválido, timeout/cancelamento e limites sem esperas reais de 180 segundos. A suíte normal não deve usar rede pública ou credenciais.
- **RF-21:** Documentar configuração por ambiente, escolha do modo, custo potencial de chamadas reais, retomada por conversationId e limitações. Um smoke test real pode ser executado separadamente quando houver configuração autorizada, nunca como requisito da suíte padrão nem com banco pessoal.

## 4. Critérios de aceite

- **CA-1 (RF-1, RF-5, RF-6):** Quando o cliente enviar “me chame de Caio” e depois “qual é meu nome?” na mesma conversa, o fake deve observar o primeiro turno completo no contexto da segunda chamada; o HTTP deve devolver a resposta roteirizada “Seu nome é Caio”, o mesmo conversationId e historyMessages igual a 2. Isso comprova integração do contexto; qualidade do modelo real é uma validação separada.
- **CA-2 (RF-5, RF-6):** Quando uma conversa tiver 16 mensagens anteriores, a chamada inicial do turno deve conter apenas as últimas 12, instruções de sistema e usuário atual uma vez; quando outra conversa perguntar pelo nome, seu contexto não deve conter os dados da primeira.
- **CA-3 (RF-7, RF-8, RF-12, RF-14):** Quando o fake solicitar list_alerts, a ferramenta real sobre Store isolada deve executar uma vez, seu resultado deve retornar à próxima chamada do modelo com correlação correta e o HTTP deve incluir resposta, trace e action/data correspondentes.
- **CA-4 (RF-8 a RF-12):** Quando o fake solicitar open_incident com checkout e sev2 após pedido explícito atual, exatamente um incidente deve ser criado e a resposta final deve refletir o ID observado. Na continuação que pede somente listagem, a ordem histórica não deve criar outro incidente.
- **CA-5 (RF-9, RF-10):** Quando o fake pedir ferramenta desconhecida, argumentos inválidos ou serviço inexistente, o executor deve registrar erro controlado, não criar registros e permitir correção limitada. Pedir low ou auth não deve produzir conversão/cadastro implícito.
- **CA-6 (RF-11):** Quando o turno atual apenas perguntar sobre um nome ou contiver negação/condição de abertura, uma chamada de mutação proposta pelo fake deve ser bloqueada sem efeito, inclusive se houver ordem antiga no histórico ou comando em um runbook.
- **CA-7 (RF-2 a RF-4, RF-19):** Quando CHAT_MODE for omitido, o modo local deve funcionar sem chave e sem rede; quando llm estiver configurado sem chave/modelo ou com modo inválido, startup deve falhar claramente; quando houver estratégia fake injetada, não deve exigir credencial.
- **CA-8 (RF-13 a RF-15):** Quando um turno llm concluir, o JSON deve preservar campos existentes, mode llm e métricas de chamadas/latência/histórico. Sem ferramenta, action/data devem ser null; com várias ferramentas, corresponder à última bem-sucedida, com trace de todas.
- **CA-9 (RF-16, RF-17):** Quando o fake nunca gerar resposta final, deve parar no teto configurado; quando simular timeout, deve retornar 504, sinalizar cancelamento e não executar novas ferramentas após o encerramento. Testar limites com configuração curta injetada.
- **CA-10 (RF-17, RF-18):** Quando ocorrer erro de provedor, saída inválida ou falha na geração final, a API deve retornar erro sanitizado e não acrescentar par parcial. Uma mutação já confirmada antes da falha deve permanecer observável, sem retry automático que a duplique.
- **CA-11 (RF-18 a RF-20):** Quando testes existentes e novos forem executados, devem passar junto do typecheck; regressão local/MCP/CLI deve permanecer preservada e os testes novos não devem consultar provedor real.
- **CA-12 (RF-21):** Quando o guia for entregue, deve distinguir prova com fake de execução real e mostrar configuração sem .env ou segredos versionados, com exemplos usando conversationId retornado.

## 5. Entidades e fluxo

- **StrategyInput:** contrato atual com message e history.
- **Cliente de modelo:** fronteira externa substituível, com resposta textual ou chamadas de ferramenta, sinal de cancelamento e erros.
- **Registro de ferramentas:** funções locais existentes, acessadas por adaptador controlado.
- **Execução de turno:** orçamento de tempo/chamadas, contexto transitório e trace; não é memória persistente adicional.
- **StrategyResult:** ampliação compatível para modo llm, trace e métricas, sem remover resultado local.
- **ConversationStore:** permanece responsável pelo par atômico e recuperação de histórico; não acessa provedor de modelo.

## 6. Fora de escopo

- Plan-and-Execute, comparação em arena e benchmarks de qualidade de estratégias.
- Reflection/crítico e aprendizado pós-turno.
- Embeddings, MemoryStore semântica, userId e memória entre conversas.
- Streaming, frontend, agentes múltiplos ou migração para workflows completos.
- Autenticação/multitenancy, implantação e alteração do servidor MCP.
- Memória ilimitada: nome fora da janela de 12 mensagens não é lembrança garantida.
- Desfazer operações externas, idempotência distribuída ou garantia para turnos simultâneos na mesma conversa.

## 7. Decisões propostas e lacunas de planejamento

1. OpenRouter é a referência de provedor, pois corresponde ao curso analisado. OPENROUTER_MODEL é explícito, sem escolher silenciosamente um modelo comercial.
2. O modo padrão continua local; ativar llm deve ser uma decisão explícita de configuração. Injeção de estratégia permanece prioritária.
3. A integração implementará comportamento ReAct por chamadas de ferramentas; escolher SDK/loop próprio ou biblioteca no planejamento, considerando Node 22, ESM strict, Zod 4 e adaptação das ferramentas existentes. Não copiar dependências antigas do curso sem verificar compatibilidade.
4. Os tetos e códigos HTTP propostos devem ser revisados como contrato de produto. O executor precisa aplicar autorização de mutação e cancelamento; prompt sozinho não comprova RF-11.
5. Escolher representação mínima de trace e política de sanitização, sem persistir mensagens internas ou raciocínio privado.
6. O núcleo LLM ausente no projeto está sendo acrescentado em feature própria; os números das specs locais não correspondem aos números das specs do curso.
7. Nenhuma fase posterior é autorizada por este pedido. Revisão humana permanece pendente.

## 8. Base da comparação com o curso

A análise anterior leu o código e os roteiros públicos, sem executar o módulo:
- [Roteiro da unidade 2](https://github.com/unipds-engenharia-de-ia-aplicada/engenharia-de-software-com-ia-aplicada/blob/main/modulo04-criacao-de-agentes-autonomos-novo/02-padroes-de-raciocinio-e-execucao/UNIDADE.md): núcleo de raciocínio e fábrica do modelo já presentes antes da memória.
- [Estratégia ReAct](https://github.com/unipds-engenharia-de-ia-aplicada/engenharia-de-software-com-ia-aplicada/blob/main/modulo04-criacao-de-agentes-autonomos-novo/04-memoria-e-reflexao-em-agentes-autonomos/src/agents/react.ts): histórico seguido da mensagem atual e ferramentas oferecidas ao agente.
- [Modelo](https://github.com/unipds-engenharia-de-ia-aplicada/engenharia-de-software-com-ia-aplicada/blob/main/modulo04-criacao-de-agentes-autonomos-novo/04-memoria-e-reflexao-em-agentes-autonomos/src/agents/model.ts): integração via OpenRouter.

Esses links são referência de comportamento, não uma seleção de SDK ou documentação atual de API. Fontes técnicas atuais serão consultadas no planejamento.

## 9. Estado das fases

- Especificação e checklist: preparados.
- Revisão humana da especificação: pendente.
- Plano e documentos complementares: preparados em 2026-10-26 após /speckit.plan; revisão humana pendente. Ver [plano](./plan.md) e documentos associados.
- Tarefas: doze tarefas preparadas em 2026-10-26 após /speckit.task; revisão humana pendente. Ver [tarefas](./tasks.md).
- Implementação: entregue após /speckit.implement.
- Testes e runtimes: 154/154 testes aprovados em Node 22.20.0; typecheck e exemplo offline aprovados. Evidências em [tarefas](./tasks.md).
- Smoke real: não executado; requer chave e modelo configurados.
- Revisão humana final: pendente.
