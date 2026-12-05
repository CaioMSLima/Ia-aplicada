# Tarefas — Status de provedores externos

Origem: [spec](./spec.md), [plano](./plan.md). Complementos: [pesquisa](./research.md), [modelo](./data-model.md), [contrato](./contracts/README.md), [guia](./quickstart.md).

Status: implementação autorizada por /speckit.implement em 2026-10-24. Tarefas 1–5 concluídas; tarefa 6 com documentação/testes concluídos e pendência na checagem conjunta de exemplos de outra feature. Revisão humana final permanece pendente.

- [x] 1. Consolidar schemas e tipos de status de provedor.
  Dependência: revisão dos artefatos e autorização para implementar; política proposta de repetição deve ser consolidada antes da tarefa 3.
  Pronto: src/domain/provider-status.ts define objeto estrito provider enum/default/.describe e objeto externo status com strings não vazias; testes comprovam padrão, duas opções, inválidos e aceitação de metadados extras, sem I/O (CA-1 a CA-5).

- [x] 2. Implementar consulta única e resultado textual protegido.
  Dependência: tarefa 1.
  Pronto: ProviderStatusService recebe fetch injetável, usa GET para endpoint fixo do enum, AbortSignal.timeout(6000), valida JSON/Zod e retorna uma linha. Entrada inválida não chama fetch. Fronteira pública converte qualquer falha em string, inclusive leitura/validação inesperada; testes fake cobrem ambos os destinos, sucesso, schema inválido, JSON malformado e normalização, sem rede (CA-1 a CA-5, CA-10 a CA-12).

- [x] 3. Acrescentar limite de tentativas e timeout completo por tentativa.
  Dependência: tarefa 2 e consolidação da política proposta (timeout/rede/5xx repetíveis, outros HTTP/schema inválido não repetíveis).
  Pronto: no máximo três chamadas, cada uma com novo sinal de 6000 ms; sucesso encerra cedo; tentativa esgotada retorna observação textual. Cobrir falha de corpo, cancelamento e falhas HTTP sem deixar exceções ou rejeições de limpeza escaparem. Testes demonstram sucesso na segunda/terceira, três falhas sem quarta chamada, interrupção por 4xx inclusive 429, transiente seguido de payload inválido e timeout de corpo, sem esperar seis segundos reais (CA-6 a CA-13).

- [x] 4. Registrar check_provider_status e compor a dependência de fetch.
  Dependência: tarefa 3.
  Pronto: registro em src/agents/tools.ts expõe description/inputSchema/execute; descrição cobre suspeita externa, quando usar, limites, entrada e observação de erro. createOpsTools(service) continua válido; createOpsApplication aceita fetch fake e o encaminha corretamente. Testes usam SQLite :memory:, validam default e erro de entrada sem exceção externa e confirmam dados locais inalterados e ausência de rede em tools existentes (CA-4, CA-13, CA-14).

- [x] 5. Integrar execução assíncrona à CLI sem quebrar os consumidores atuais.
  Dependência: tarefa 4.
  Escopo de testabilidade: segundo argumento opcional de composição em runOpsCommand para injetar fetch/store/path sem mudar chamadas existentes; teste de processo usa provider inválido para garantir ausência de rede.
  Pronto: CLI reconhece o novo comando, aguarda execute antes de serializar resultado e antes de fechar composição no finally. Sucesso e observação de erro da tool geram string JSON com saída 0; parsing de comando/JSON conserva códigos existentes. Testes de consumidor demonstram ausência de serialização de Promise como {}, ordem de fechamento e execução sem rede real. Chat/benchmark e tools locais mantêm comportamento atual (CA-13, CA-14).

- [ ] 6. Concluir regressão, documentação e evidências.
  Dependência: tarefa 5.
  Pronto: README e quickstart refletem o comportamento implementado, política e exemplos; confirmar cobertura de CA-1 a CA-14 sem rede. Rodar npm test, npm run typecheck e checagem TypeScript dos exemplos; registrar resultados e runtime sem declarar revisão humana concluída. Se adicionar example.ts, usar fake fetch e validá-lo sem API pública. Preservar pendências reais e o progresso deste arquivo.

## Limites

### Evidências — 2026-10-24

Referência posterior do usuário incorporada: sucesso no formato "github está none - All Systems Operational" e observação final com orientação sobre alertas/limitação ao plantonista. A função fetchProviderStatus com fetch injetável é exportada. Corrigidos indicator/host da referência; mantidos três limites de 6000 ms já confirmados. Não há envio automático de mensagem ao plantonista nem retorno undefined.

- 110 testes passaram, incluindo 21 novos do serviço, uma integração de tool e três de CLI. npm run typecheck passou. Ambiente: Node.js 24.16.0.
- CA-1 a CA-3: padrões, destinos e entrada inválida sem rede; CA-4: descrição/schema da tool; CA-5 a CA-12: sucesso, normalização, retry/limites, timeout de fetch/corpo, HTTP, JSON/schema e falhas inesperadas; CA-13/CA-14: fake fetch, sinais controlados, CLI aguardando Promise e dados SQLite preservados.
- Política adotada ao implementar o plano: timeout/rede/5xx permitem retry; demais HTTP e JSON/schema inválido não permitem. Máximo três tentativas, sem quarta chamada.
- README/guia/contratos atualizados; example.ts 004 executado e tipado isoladamente, sem rede.
- Tarefa 6 permanece parcialmente pendente: `tsc --project specs/tsconfig.json` falha no [exemplo da feature 002](../002-persistencia-json-cli/example.ts), que contém texto de referência/código incompleto. Não foi alterado nem excluído da checagem. A checagem isolada do exemplo 004 passou. Não declarar validação conjunta ou revisão humana concluída.

Cada tarefa cabe em um commit com seus testes. Nenhuma mudança em dados ou persistência está prevista. Não acrescentar automaticamente seleção por linguagem natural, endpoint HTTP, novos provedores ou retry além do limite confirmado. Revisar os pontos propostos no plano antes de iniciar a implementação.
