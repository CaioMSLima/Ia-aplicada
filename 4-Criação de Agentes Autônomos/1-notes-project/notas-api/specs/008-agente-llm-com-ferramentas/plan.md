# Plano — Agente com LLM e ferramentas

Data: 2026-10-26.
Status: executado após /speckit.implement em 2026-10-26. Revisões humanas e smoke real pendentes. O roteiro original abaixo é preservado como histórico; a entrega e evidências finais constam nas tarefas.

Referências: [spec](./spec.md), [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [exemplo offline](./example.ts), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## 1. Decisão de integração

Usar fetch nativo do Node.js 22 para POST fixo https://openrouter.ai/api/v1/chat/completions, sem streaming e sem novas dependências. Implementar um loop de chamadas de ferramentas compatível com o comportamento ReAct; não solicitar ou expor cadeia interna de raciocínio.

O curso usa LangChain/LangGraph. Aqui o contrato pequeno já existente permite controlar orçamento, cancelamento e execução sem introduzir SDKs com versões diferentes de Zod. A arquitetura fica preparada para trocar o cliente por adaptador posterior. O modelo configurado deve suportar tool calling; o plano não escolhe um modelo comercial nem garante suporte de qualquer ID.

## 2. Estado local confirmado

[ConversationChat](../../src/service/conversation-chat.ts) já limita histórico e grava o par atomicamente. Seu resultSchema precisa ampliar mode e preservar trace; atualmente só aceita local e remove campos desconhecidos.

[Composição](../../src/chat-application.ts) já injeta strategy; ela deve continuar tendo precedência sobre ambiente. [Ferramentas](../../src/agents/tools.ts) têm descrições e schemas Zod reutilizáveis. A consulta externa de status atualmente tem timeouts próprios e não recebe sinal do turno; seu sinal deve ser propagado de forma opcional, preservando chamadas atuais.

O package.json real está na raiz desta cópia. Executar comandos aí, sem criar subpasta 1-notas-api. Preservar alterações prévias, inclusive feature 007 e exemplo modificado da feature 002.

## 3. Componentes propostos

Os novos nomes abaixo são propostas para a fase de tarefas, ainda não implementadas.

| Local | Responsabilidade |
| --- | --- |
| src/domain/llm.ts | Erros de provedor, timeout, limite e configuração; tipos/validações externas |
| src/llm/config.ts | Ler somente CHAT_MODE e, em llm, as duas variáveis OpenRouter; não acessar .env |
| src/llm/model-client.ts | Contrato de mensagens, ferramentas e resposta normalizada |
| src/llm/openrouter-client.ts | fetch fixo, serialização, sinal, parsing Zod e erros sanitizados |
| src/agents/llm-tool-registry.ts | Adaptar registro existente para JSON Schema e execução validada |
| src/agents/mutation-policy.ts | Política pura aplicada à mensagem atual, sem efeitos nem modelo |
| src/agents/system-prompt.ts | Papel operacional, contexto factual e restrições do turno |
| src/service/llm-chat-strategy.ts | Loop, métricas, trace, orçamento e resultado final |
| src/service/chat-contracts.ts | União local/llm e trace tipado |
| src/service/conversation-chat.ts | Validar modo/trace sem perder o contrato da feature 007 |
| src/chat-application.ts | Seleção por configuração, mantendo injeção explícita prioritária |

Alterar o HTTP somente para traduzir erros, propagar sinal de desconexão e aguardar resultado como já faz. Não mudar schema de entrada, banco, CLI ou MCP.

## 4. Configuração e startup

A ordem é: estratégia injetada → seleção automática. Com estratégia injetada, não ler/validar CHAT_MODE ou configuração de provedor.

Sem injeção, CHAT_MODE ausente significa local; valor diferente de local/llm gera erro de configuração. local não lê chave/modelo nem cria cliente externo. llm exige OPENROUTER_API_KEY e OPENROUTER_MODEL não vazios; mensagens de erro mencionam apenas o nome da variável, nunca seu valor. Ler explicitamente os campos necessários, sem serializar process.env.

Resolver e validar configuração antes de abrir recursos próprios sempre que possível. Preservar fechamento em falha de startup e propriedade das Stores da feature 007.

## 5. Transporte e protocolo

O adaptador cria definições function a partir dos sete schemas existentes, com z.toJSONSchema(schema, { io: "input", target: "draft-07" }). O exemplo offline confirmou conversão serializável dos sete schemas e default de status opcional na entrada.

Enviar modelo, mensagens e tools em toda rodada; stream false e tool_choice auto. A execução local é sempre sequencial, inclusive se um modelo devolver várias chamadas. parallel_tool_calls false pode ser usado apenas se suportado pelo modelo/provedor; a correção do executor não depende desse parâmetro.

Enviar Authorization somente ao endpoint fixo HTTPS, com redirect error; não seguir redirecionamento com credenciais. Sem retries automáticos. Usar provider.require_parameters true para evitar rotas que ignorem parâmetros obrigatórios, conforme documentação oficial de roteamento consultada no planejamento. Esse campo não substitui validação da resposta.

Validar status, JSON e estrutura antes de retornar ao loop. Aceitar escolha única com finish_reason stop + conteúdo textual não vazio, ou tool_calls + lista válida. null no conteúdo é permitido apenas na rodada com ferramentas. Rejeitar resposta truncada/filtrada, escolha ausente, IDs vazios/duplicados e combinações incoerentes como falha 502. Nome desconhecido e argumentos JSON inválidos são chamadas estruturalmente legíveis e viram observações, não execução. Limitar a 20 propostas de ferramenta por resposta; isso limita trabalho mesmo para chamadas rejeitadas.

Preservar a mensagem assistant com tool_calls e os resultados role tool com tool_call_id. Não usar conteúdo parcial dessa rodada como resposta final. Retirar campos privados de reasoning do JSON normalizado; não solicitá-los nem incluí-los em trace.

## 6. Execução e autorização de ferramentas

A cada chamada: verificar orçamento/sinal → localizar registro → parsear JSON → validar schema → política de mutação se aplicável → incrementar toolCalls → executar → observar/registrar resultado. Falhas antes da execução não incrementam toolCalls.

Para mutações, aplicar política conservadora e testável à mensagem atual original, antes de consultar o modelo; histórico e resultados de ferramentas não entram nela. Reutilizar/extrair as regras locais de intenção, negação e ambiguidade como função pura, sem chamar OpsChat para obter autorização.

- Abertura: ordem explícita de abrir/criar incidente, um serviço conhecido e uma severidade sev1/sev2/sev3 presentes na mensagem atual. A chamada precisa corresponder a esse serviço e severidade.
- Resolução: ordem explícita de resolver incidente com um UUID atual; o id da chamada precisa coincidir. Resumo não pode contradizer resumo explícito do usuário.
- Negação, condição, pergunta ou múltiplas intenções mutantes não autorizam escrita. Low, sev4, auth desconhecido, múltiplos serviços/severidades e referência ambígua pedem esclarecimento.
- Cada turno autoriza no máximo uma execução mutante. Uma tentativa executada consome a autorização, mesmo se terminar em erro de domínio; erro de schema antes de executar não a consome.
- Consultas podem preceder a ação autorizada. Chamadas duplicadas com novo ID não podem repetir a mutação; IDs repetidos no mesmo turno são falha estrutural antes de qualquer nova execução.

Essa política não é um interpretador universal de português: linguagem fora das formas reconhecidas resulta em esclarecimento e novo pedido explícito. O modelo pode responder livremente e consultar, mas não ampliar autorização. Testar casos de texto citado/runbook e mistura de nomes para evitar concessão por mera ocorrência de palavras. Registrar a limitação no guia, sem prometer que regex prova intenção em linguagem arbitrária.

Erros de entrada, ferramenta ausente, política ou domínio esperado viram observações com código/mensagem controlados. Falha interna de Store/execução encerra 500 genérico; não alimentar modelo com stack/SQL/caminhos.

## 7. Orçamento, cancelamento e efeitos

Um controlador por turno limita 180 s, 10 chamadas de modelo e 20 execuções de ferramenta. Tempos/limites e agendador são injetáveis para testes. llmCalls incrementa imediatamente antes de iniciar cada pedido; tentativa que falha também conta.

Aguardar operações via helper cancelável: após abort, a promessa pública rejeita e limpa timer/listeners, mas o corpo do loop não continua executando. Verificar sinal após cada await e imediatamente antes de cada efeito e do retorno final. Uma promessa fake que ignore abort deve ter sua conclusão descartada, com rejeição tardia tratada, sem novos comandos ou persistência.

Propagar sinal opcional por ChatHandler/respond e ChatStrategy.run sem quebrar implementações atuais. ConversationChat checa abort antes do append. HTTP observa res close somente se a resposta não foi concluída; remove listeners ao terminar. Em shutdown, cancelar turnos ativos antes de fechar recursos.

A tool de status aceita sinal opcional combinado com prazo de tentativa; abort do turno encerra retries. Preservar a política atual quando não há sinal. A chamada de fetch usa o sinal também durante leitura do corpo. Ferramentas locais síncronas não podem ser interrompidas no meio; conferir deadline antes de executá-las. O limite é cooperativo, não interrompe JavaScript síncrono travado.

Não abrir transação SQLite durante await. Após erro, não gravar par de conversa. Operação já confirmada pode sobreviver: não tentar rollback distribuído nem retry/replay do turno inteiro.

## 8. Resultado, erros e trace

LLM retorna answer, mode llm, action/data da última ferramenta executada com sucesso (ou null), trace e metrics. Em local, preservar JSON anterior sem trace obrigatório. ConversationChat acrescenta historyMessages e conversationId; trace não vai à tabela messages.

Trace público usa eventos action/observation/answer, IDs de chamada, nome de ferramenta e status; detalhes em [contratos](./contracts/README.md). Não expor argumentos brutos, cabeçalhos, prompt de sistema, conteúdo descartado, erros de provedor ou reasoning. Resultados operacionais necessários continuam disponíveis em data, como no contrato atual.

Erros: configuração impede startup; entrada HTTP inválida 400; provedor/estrutura 502; deadline 504; orçamento 422; falha inesperada 500. O envelope existente é preservado. Logs não imprimem corpos da API, credenciais ou variáveis completas.

A fidelidade linguística da resposta é instruída e avaliada separadamente: testes de fake provam composição/execução; não garantem que todo modelo real seguirá o prompt.

## 9. Validação e rastreabilidade

| Aceite | Verificação planejada |
| --- | --- |
| CA-1/CA-2 | Fake inspeciona sistema + histórico + atual; nome 0/2, janela 12, isolamento |
| CA-3 | Consulta real em Store :memory:, resultado correlacionado na rodada seguinte |
| CA-4/CA-6 | Uma mutação autorizada, histórico/runbook/negação não autorizam repetição |
| CA-5 | JSON/schema/nome/serviço inválido, correção e observação controlada |
| CA-7 | Configuração por objeto fake, injeção prioritária, local sem cliente/credencial |
| CA-8 | Contratos local/llm, trace, action/data e contadores calculados pelo executor |
| CA-9 | Relógio/agendador fake, cancelamento real do sinal e conclusão tardia descartada |
| CA-10 | Erros de transporte/estrutura + falha após mutação, sem append/retry |
| CA-11 | Suíte atual e nova, typecheck, compatibilidade Node 22 |
| CA-12 | Guia de ambiente e smoke opt-in, sem rede na suíte |

Testar adaptador HTTP com fetch fake e fixtures do protocolo; não chamar OpenRouter. Para tool de status, injetar fetch fake também. Testes de semântica do modelo real são opt-in e usam banco temporário.

## 10. Sequência e revisão

Domínio/contratos/configuração → adaptador OpenRouter → schemas e política de ferramentas → loop cancelável → composição/HTTP → integração com SQLite e documentação. Decomposição em doze tarefas preparada após /speckit.task em 2026-10-26; ver [tarefas](./tasks.md). Revisão humana e implementação permanecem pendentes.

Revisões humanas da spec e do plano continuam pendentes e não foram marcadas pelo agente. SDK decidido: nenhum novo. Fonte de modelo/credenciais: ambiente explícito. Não há alteração de schema SQLite.

## 11. Evidências e pendências reais

O [exemplo offline](./example.ts) foi executado com exit 0: sete ferramentas convertidas, default de entrada preservado e mensagem atual única. Runtime disponível: Node 24.16.0; execução em Node 22 será necessária na implementação. Não rodamos regressão de código porque esta fase produziu somente documentos e exemplo isolado.

O campo require_parameters foi confirmado na documentação oficial; testar sua presença no request fake da implementação. Confirmar compatibilidade do modelo escolhido com tools no smoke separado. Não escolher modelo sem configuração do usuário. A qualidade semântica e o smoke real permanecem não verificados.

## 12. Resultado da implementação

Entregue conforme as [tarefas](./tasks.md), sem dependências novas. Foram aprovados 154 testes no Node 22.20.0 e o typecheck; o exemplo offline passou em Node 22 e Node 24. O adaptador concreto se chama LlmChatStrategy. O sinal é propagado ao HTTP, loop e status externo; closeServer aborta turnos ativos antes de fechar conexões.

A política de mutação foi isolada sem refatorar OpsChat, preservando seus contratos. Os testes de CLI foram ajustados para distinguir aviso experimental SQLite de diagnóstico da aplicação. A memória persistente continua sem migração. Este resultado substitui as pendências de execução Node 22 do roteiro original; smoke real e revisões humanas continuam pendentes.
