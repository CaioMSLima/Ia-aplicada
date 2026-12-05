# Especificação 015 — Resiliência de modelo

Data: 2026-11-01.
Status: implementação realizada em 2026-11-01 por /speckit.implement, sob a premissa P-1. Q-1 e revisões humanas permanecem pendentes; autorização para implementar não foi registrada como aprovação dos documentos. Evidências em [validação](./validation.md).

Referências: [constituição](../constitution.md), [grafo unificado](../014-grafo-unificado/spec.md), [contratos atuais](../014-grafo-unificado/contracts/README.md), [plano para revisão](./plan.md), [tarefas para revisão](./tasks.md), [checklist](./checklists/requirements.md).

Pedido original: “Resilencia de modele; .en: OPENROUTER_MODEL_FALLBACK; fabrica model.ts: withRetry no primário; withFallbacks([reserva]); trace: evento fallback; métricas.modelUSed; caso nada funcione, 503”.

Normalizações: resiliência de modelo; variável de ambiente OPENROUTER_MODEL_FALLBACK; campo público metrics.modelUsed. A menção a .en foi interpretada como configuração de ambiente: o projeto continua sem ler ou criar arquivos .env. model.ts, withRetry no primário e withFallbacks com uma reserva são restrições técnicas explícitas do pedido, não decisões adicionais desta fase. Localização da fábrica e adaptação dos clientes ficam no planejamento.

## 1. Contexto e problema

O chat depende do OpenRouter para rotear pedidos e executar react, planExecute e reflect. Atualmente uma falha encerra a inferência sem retry ou troca de modelo. O [roteador estruturado](../../src/llm/route-model.ts) desativa retries e recusa mais de uma requisição de transporte por decisão; o [cliente nativo](../../src/llm/openrouter-client.ts) também não possui reserva. Erros previsíveis de provedor são traduzidos hoje em 502.

Uma falha transitória ou indisponibilidade de um modelo não deve impedir uma resposta quando uma tentativa limitada ou o modelo reserva puder atender à mesma inferência. A recuperação precisa ser observável, respeitar os limites do turno e preservar ferramentas já executadas. O grafo não pode reiniciar para tentar outro modelo.

**Premissa de escopo P-1:** a política cobre as inferências síncronas do roteador e das três estratégias, incluindo planejamento, execução e revisão. Sumarização e aprendizado mantêm seus contratos próprios. A pergunta sobre esse alcance foi apresentada ao usuário; a premissa permite redigir a especificação, sem presumir sua confirmação.

## 2. Histórias de usuário

- **US-1 (P1):** Como usuário do chat, quero que falhas transitórias tenham recuperação limitada, para receber resposta sem reenviar um turno com possíveis efeitos.
- **US-2 (P1):** Como operador, quero configurar um modelo reserva, para continuar atendendo quando o primário não funcionar.
- **US-3 (P1):** Como operador, quero identificar o fallback e o modelo que respondeu, para compreender o comportamento e seus custos.
- **US-4 (P1):** Como cliente da API, quero receber 503 quando nenhuma alternativa produzir resultado válido, para distinguir indisponibilidade de um pedido inválido.
- **US-5 (P1):** Como mantenedor, quero preservar limites, cancelamento, autorização e persistência, para evitar chamadas ilimitadas ou repetição de ferramentas.

## 3. Requisitos funcionais

### Configuração e abrangência

- **RF-1:** Manter OPENROUTER_MODEL como primário e aceitar OPENROUTER_MODEL_FALLBACK como reserva opcional. Ausência da variável desabilita a troca de modelo; a política limitada de retry do primário permanece disponível.
- **RF-2:** No modo LLM, validar a configuração antes de efeitos de inicialização. Reserva informada deve ser um identificador não vazio após a normalização já usada para modelos, distinto do primário normalizado. Vazio/espaços ou tipo inválido em injeção tipada são erro de configuração, sem fallback silencioso. Não consultar o provedor para validar a existência do modelo no startup.
- **RF-3:** Continuar recebendo configuração do ambiente ou injeção explícita. Não ler .env, persistir chave, alterar ambiente global ou criar nova credencial para a reserva. Ambos usam a integração OpenRouter já autorizada.
- **RF-4:** Preservar CHAT_MODE=local sem LLM, chave ou tentativa de reserva. O novo comportamento não transforma strategy em escolha de modelo, nem altera react/planExecute/reflect ou o override de estratégia.
- **RF-5:** Sob P-1, encaminhar toda inferência síncrona do grafo pela política central da fábrica denominada model.ts. Não proteger só o roteador enquanto geração continua sem reserva. Não incluir automaticamente sumarização, reflexão de aprendizado, embeddings ou chamadas HTTP de ferramentas.

### Ordem de recuperação e validade do resultado

- **RF-6:** Aplicar withRetry ao primário e, após sua política terminar sem resultado válido, usar withFallbacks com a única reserva configurada. Não envolver o conjunto primário + reserva em um retry externo que reinicie os dois. O planejamento fixará o número finito de tentativas do primário e a espera limitada entre elas; esses valores serão explícitos e testáveis, sem herdar defaults ocultos do SDK.
- **RF-7:** A reserva recebe uma tentativa por inferência nesta feature, sem retry próprio, cadeia adicional de modelos, retorno ao primário na mesma inferência ou fallback para interpretador local. Se não houver reserva, encerrar após a política do primário.
- **RF-8:** A unidade de recuperação é uma chamada de inferência, com o mesmo snapshot de mensagens, ferramentas, schema e opções funcionais. Não refazer contexto, roteamento já concluído, planejamento confirmado ou o turno inteiro. Uma chamada posterior começa pelo primário novamente; não há preferência global ou afinidade persistida pela reserva.
- **RF-9:** Considerar sucesso somente uma saída válida para a operação. Decisão estruturada deve respeitar o mesmo enum/schema; uma resposta final não pode ser vazia; protocolo de ferramentas deve conservar seus contratos. Resultado inválido ou parsed null não deve ser tratado como sucesso por ter havido resposta HTTP. O planejamento definirá a classificação de falhas e quais permitem retry, fallback direto ou término, incluindo incompatibilidade de capacidades.
- **RF-10:** Falhas transitórias de rede, limitação de taxa e indisponibilidade upstream são candidatas à política limitada. Não repetir automaticamente erros de entrada, configuração, autenticação inválida, payload inválido, execução de ferramenta, Store, autorização ou limites do turno. Abort e prazo global vencido impedem qualquer nova tentativa ou troca, ainda que o wrapper genérico capture exceções.
- **RF-11:** Preservar suporte necessário a JSON Schema, ferramentas e correlação de mensagens em ambos os modelos. Falta de capacidade não autoriza remover schema/definições ou trocar silenciosamente para parsing de texto. Falhas só são traduzidas em erros públicos sanitizados depois de a política decidir se haverá recuperação; não perder prematuramente a informação necessária para classificar a falha.

### Trace e identificação do modelo

- **RF-12:** Emitir evento de type fallback quando a troca para a reserva realmente começar, antes de sua tentativa. Configuração de reserva e retries do próprio primário não geram esse evento. O evento representa ativação, não afirma sucesso.
- **RF-13:** Todo evento fallback deve conter node do passo de origem, modelo de origem, modelo de destino e motivo sanitizado identificável. Se houver várias inferências no mesmo nó, sua ordem/correlação deve permitir distinguir as trocas. Não expor exceção bruta, chave, prompt, mensagens ou fatos privados. Campos exatos de correlação e códigos de motivo serão fechados no planejamento.
- **RF-14:** Manter a ordem causal e os eventos atuais, inclusive route, action, observation, answer e summarize. Fallback de modelo não é alteração de strategy e não emite outra decisão route para substituir uma decisão já válida. Eventos fallback não podem ser duplicados por diferentes camadas de retry.
- **RF-15:** Publicar metrics.modelUsed como identificador do modelo que produziu a resposta final apresentada ao usuário. Não usar sempre o primário configurado nem escolher apenas o último modelo tentado sem sucesso. Se o provedor informar o identificador efetivo, usá-lo; quando não informar, usar o identificador da configuração da tentativa bem-sucedida, sem alegar conhecer o backend de um alias.
- **RF-16:** Em turno misto, modelUsed representa a geração final, enquanto fallback no trace representa as transições anteriores. Por exemplo, reserva pode decidir a rota e primário produzir a resposta: modelUsed deve indicar o primário. No modo local, retornar modelUsed null, sem inventar identificador de LLM. HTTP e CLI devem preservar o novo diagnóstico sanitizado.
- **RF-17:** Se o turno falhar, não produzir métricas ou resposta de sucesso com um modelUsed fictício. Preservar observabilidade da tentativa de fallback mesmo quando a reserva falhar, por contrato de diagnóstico sanitizado a definir no plano; não acrescentar prompt/estado bruto ao envelope de erro.

### Orçamento, efeitos e erros

- **RF-18:** Contar cada tentativa física de inferência em llmCalls, inclusive retries e reserva. Todas consomem o mesmo teto e prazo do turno. Esperas entre tentativas também cabem no prazo. Nenhum wrapper pode ocultar chamadas adicionais ou multiplicar retries de transporte/SDK. Não aumentar os limites atuais para acomodar a feature.
- **RF-19:** Estimar e acumular os payloads efetivamente enviados em todas as tentativas. promptTokens soma somente usage real disponível; tentativa enviada sem usage válido torna o total indisponível, não zero nem uma soma parcial enganosa. Não confundir retry agendado e cancelado antes do envio com consumo de modelo. contextPruning continua calculado uma vez, e métricas de resumo/aprendizado continuam separadas sob P-1.
- **RF-20:** Nunca executar ferramentas dentro do bloco repetível de inferência. Preservar observações, IDs vistos, autorização pela mensagem atual original e tentativa mutante consumida ao trocar de modelo. Não repetir abertura/resolução de incidente para recuperar uma geração posterior, nem tratar uma falha de ferramenta como gatilho para repetir o grafo.
- **RF-21:** Quando todas as alternativas aplicáveis falharem sem resultado válido, representar indisponibilidade por erro de domínio e responder HTTP 503 com envelope de erro sanitizado. Isso inclui primário esgotado sem reserva configurada. Não responder 200 com texto de erro ou retornar 502 para o esgotamento coberto pela nova política.
- **RF-22:** Manter precedência dos erros específicos: validação 400, conversa inexistente 404, limite do turno 422, prazo global 504 e cancelamento conforme transporte. Uma falha anterior do primário não permite converter esses casos em 503 nem invocar a reserva depois do abort.
- **RF-23:** Confirmar o par de mensagens somente após resultado final válido, preservando as regras atuais de aprendizado. Falha esgotada não grava resposta de assistente. Efeitos de ferramentas, criação de conversa e resumo previamente confirmado podem sobreviver, conforme os contratos atuais; não prometer rollback global.
- **RF-24:** Cobrir com testes determinísticos de modelos/transporte/relógio fake: sucesso inicial, recuperação no primário, reserva bem-sucedida, esgotamento 503, reserva ausente, cancelamento/limites durante espera/troca, saída inválida, métricas, trace, concorrência e ausência de replay. Manter testes e typecheck em Node 22, sem rede externa ou credenciais reais.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1 a RF-4):** Quando a reserva estiver ausente, o sistema deve funcionar com o primário e seus retries limitados; quando a reserva informada for vazia, inválida ou igual ao primário normalizado no modo LLM, o sistema deve rejeitar a configuração antes de efeitos. Quando estiver em modo local, deve continuar sem LLM e com modelUsed null.
- **CA-2 (RF-5 a RF-8):** Quando o primário responder validamente na primeira tentativa, o sistema deve encerrar a inferência sem chamar a reserva ou emitir fallback; quando falhar transitoriamente e recuperar dentro da política, deve repetir somente essa inferência e continuar sem evento de troca.
- **CA-3 (RF-6, RF-7, RF-12, RF-13):** Quando o primário esgotar a política e houver reserva disponível dentro do orçamento, o sistema deve registrar um único fallback com node correto antes de uma tentativa na reserva, enviando o mesmo snapshot funcional.
- **CA-4 (RF-9 a RF-11):** Quando uma alternativa devolver resultado inválido para o schema/protocolo, o sistema deve impedir uso dessa saída e aplicar a classificação de recuperação definida, sem remover validação nem executar ferramentas de um lote inválido.
- **CA-5 (RF-14 a RF-16):** Quando a reserva produzir a resposta final, o sistema deve expor seu identificador em metrics.modelUsed; quando a reserva for usada somente numa inferência anterior e o primário gerar a resposta final, deve identificar o primário e preservar os eventos de troca anteriores.
- **CA-6 (RF-17, RF-21, RF-23):** Quando primário e reserva falharem, ou quando o primário esgotar sem reserva configurada, o sistema deve responder 503 sanitizado, sem resposta de sucesso, modelUsed fictício ou append do par, preservando diagnóstico de fallback quando houver.
- **CA-7 (RF-18, RF-19):** Quando houver várias tentativas, o sistema deve contar cada envio no orçamento e nos custos estimados; se qualquer tentativa enviada não fornecer usage válido, deve informar promptTokens indisponível. Espera cancelada antes do envio não deve criar consumo fictício.
- **CA-8 (RF-10, RF-18, RF-22):** Quando ocorrer abort, prazo global ou limite de chamadas durante retry/espera/fallback, o sistema deve interromper sem nova tentativa e manter o erro específico, sem convertê-lo em indisponibilidade 503.
- **CA-9 (RF-8, RF-20, RF-23):** Quando uma geração posterior a uma ferramenta mutante precisar de reserva, o sistema deve preservar a observação e a tentativa consumida sem executar novamente a ferramenta; eventual falha final não deve alegar rollback do efeito anterior.
- **CA-10 (RF-8, RF-13, RF-15, RF-24):** Quando dois turnos concorrentes usarem modelos diferentes, o sistema deve manter escolhas, contadores e eventos isolados; quando uma nova inferência começar, deve seguir a política do primário sem herdar uma reserva global.
- **CA-11 (RF-24):** Quando a feature for implementada, a suíte de cenários e regressões e o typecheck devem passar em Node 22 com fakes, e a documentação deve distinguir modelo configurado, identificação efetiva, uso desconhecido e políticas auxiliares fora do escopo.

## 5. Fora de escopo

- Mais de um modelo reserva, balanceamento, circuit breaker, afinidade global, seleção por custo/qualidade ou troca entre provedores.
- Retry de ferramenta, replay do turno/grafo, aumento de limites ou rollback distribuído de incidentes.
- Streaming, autenticação nova, gravação/leitura de .env, persistência de preferência de modelo ou endpoint novo.
- Garantia de disponibilidade, qualidade ou economia monetária de um modelo real a partir de fakes.
- Sob P-1, mudança de política de sumarização/aprendizado, embeddings ou status de provedores externos.
- Implementação, escolha da posição exata da fábrica, novos pacotes ou definições de classes/assinaturas nesta fase.

## 6. Premissas, questões e passagem de fase

- **Q-1 — escopo perguntado ao usuário:** aplicar ao roteador e às três estratégias, também a resumo/aprendizado, ou somente ao roteador? Sem resposta até esta redação, P-1 assume o primeiro caso, recomendado por afetar o atendimento síncrono. A confirmação continua pendente; não registrar resposta em nome do usuário.
- **P-2 — compatibilidade de configuração:** reserva opcional; ausência desativa troca, valor explicitamente inválido falha no modo LLM. Essas regras estão explícitas para revisão.
- **P-3 — semântica de modelUsed:** modelo da resposta final, com identificação efetiva quando informada e identificador configurado como alternativa identificável. Modelos usados apenas em etapas anteriores ficam explicados por seus eventos fallback. Modo local usa null.
- **P-4 — HTTP 503:** significa esgotamento da política de inferência coberta, sem engolir validação, cancelamento, prazo ou limite do turno.
- **Planejamento:** fixar quantidade de tentativas do primário, espera/jitter e limites operacionais; tabela de falhas elegíveis e capacidades; esquema/correlação de fallback; caminho da fábrica e adaptação dos dois transportes atuais; propagação de identificação real; observabilidade segura em 503. Não assumir defaults da biblioteca ou código sanitizado atual como informação suficiente para classificar falhas.

O planejamento deve produzir research.md, data-model.md, contracts/README.md e quickstart.md; example.ts somente quando útil e validável. Na especificação, plano e tarefas foram criados como marcadores futuros. Em 2026-11-01, a pedido de /speckit.plan, o plano e seus complementos foram preparados para revisão; depois, /speckit.task autorizou preparar 24 tarefas, todas não executadas. Q-1 segue sem resposta, P-1 permanece condicional e nenhuma revisão humana foi marcada automaticamente.

Atualização da implementação: /speckit.implement autorizou executar a lista sob P-1, sem incluir auxiliares ou marcar revisão humana. A política usa duas primárias/500 ms e uma reserva, conforme o plano. A documentação atual não fornece código inequívoco de capacidade/modelo para 400/404: esses casos permanecem terminais; 503 de falta de provider é classificado pelo status documentado. A enumeração pública reserva motivos específicos sem fingir que foram detectados por texto livre. Ver [decisões e fontes](./research.md) e [evidências](./validation.md).

### Fontes consultadas

Context7 foi consultado para LangChain JavaScript; os resultados sobre [retry/fallback de modelos](https://docs.langchain.com/oss/javascript/langchain/middleware/built-in) e [tolerância a falhas](https://docs.langchain.com/oss/javascript/langgraph/fault-tolerance) reforçam a distinção entre falhas recuperáveis e cancelamento. Eles descrevem também middleware/políticas de nós, não provam a composição exata dos Runnables solicitados.

As assinaturas e fontes do @langchain/core 1.3.2 instalado foram inspecionadas: withRetry usa limite de tentativas e withFallbacks aceita lista de reservas ou objeto com fallbacks. A evidência local sustenta a restrição pedida, sem implementar a fábrica nem afirmar que um wrapper genérico preserva por si só os guardrails deste projeto. Tipos, composição e propagação de abort precisarão de validação executável no planejamento/implementação.
