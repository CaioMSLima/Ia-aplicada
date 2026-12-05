# Modelo de dados 017

Status: modelo implementado por autorização /speckit implement, com ajustes físicos descritos abaixo. Ver [evidências](./validation.md) e [plano](./plan.md); revisões formais permanecem pendentes. Referências: [spec](./spec.md), [contratos](./contracts/README.md), [pesquisa](./research.md).

## 1. Entidades preservadas

RequestSnapshot/RequestRecord v1, requests e trace_events permanecem com os campos e contratos atuais. request_id continua identificador opaco e chave de correlação interna, não uma credencial. O GET individual continua devolvendo somente o snapshot antigo.

Para status são usados finishedAt, durationMs, outcome, metrics.route e metrics.modelUsed. startedAt não determina a inclusão. Não usar metrics.latencyMs no lugar de durationMs, nem preencher modelUsed em uma falha.

## 2. Tipos propostos e validação

Todos os objetos de domínio/transporte são projetados por whitelist e validados com Zod; objetos internos/saída usam strictObject. Os nomes abaixo indicam os schemas a criar.

| Schema | Campos/regras |
|---|---|
| statusQuerySchema | since textual opcional; regex de dígitos ASCII não vazios, transform Number, inteiro seguro de 1 a 720; default 24 somente na ausência; desconhecidos rejeitados |
| usageTokenValueSchema | inteiro de 0 a Number.MAX_SAFE_INTEGER; null representa ausência/invalidez do campo do provedor |
| usageCostValueSchema | número finito não negativo recebido do provedor; converter para decimal canônico; custo nulo/ausente/inválido vira desconhecido |
| decimalUsdSchema | string canônica não negativa; sem sinal, expoente, zeros à esquerda desnecessários ou zeros fracionários finais; zero é "0" |
| requestUsageSchema | version 1, scopeComplete boolean, attempts inteiro seguro não negativo; tokens.prompt/completion/total e cost como acumuladores descritos abaixo |
| statusSourceRowSchema | finishedAt válido, durationMs finito não negativo, outcome fechado succeeded/failed/cancelled, route válida ou null, modelUsed técnico sanitizado ou null, usage válido ou null e subtotais legados validados |
| statusResponseSchema | envelope/agrupamentos dos contratos, inteiros seguros, durações finitas, datas UTC, moeda USD e invariantes de cobertura/contagens |

A query ainda é URLSearchParams quando o HTTP verifica getAll("since").length e chaves desconhecidas. Nunca converter primeiro com Object.fromEntries: perderia duplicatas. A string "024" é permitida pela regra de dígitos e normalizada para 24; espaço, sinal, decimal e expoente não são. Omitido é diferente de vazio.

### RequestUsage persistido

- version: 1, versão independente do schemaVersion do snapshot.
- scopeComplete: boolean; verdadeiro apenas quando todos os caminhos de envio foram instrumentados e seus escopos já fecharam. Não depende de sucesso do negócio.
- attempts: quantidade de envios reais observados.
- tokens.prompt, tokens.completion e tokens.total: cada um contém knownSum (inteiro seguro não negativo) e unknownAttempts (inteiro seguro entre 0 e attempts).
- cost: knownSum em USD decimal canônico e unknownAttempts entre 0 e attempts.
- Componentes são independentes: prompt válido não é apagado por completion inválido; total_tokens é usado quando reportado, sem inferir pela soma de prompt/completion, conforme P-6. Divergência entre os componentes não provoca arredondamento/reconstrução.
- Na ausência certificada de envio: scopeComplete true, attempts 0, todas as knownSum zero e unknownAttempts zero.
- Se uma tentativa ainda não respondeu ao selar, cada campo sem dado conhecido conta uma vez como desconhecido. Não contar um mesmo envio duas vezes por callback/retorno.
- scopeComplete false pode coexistir com attempts 0 e unknownAttempts 0: há incerteza sobre possíveis envios não observados/futuros, além das tentativas já conhecidas.
- Se attempts 0 e scopeComplete true, knownSum deve ser zero em todos os campos. Contadores e somas não aceitam overflow; invalidade interna não deve fabricar dado completo.

## 3. Ledger efêmero por request

Estado não persistido por tentativa: identificador único no request, escopo proprietário (grafo/summary), modelo configurado/efetivo sanitizado quando conhecido, instante lógico de send e campos conhecidos de uso/custo. Sem mensagens, argumentos ou payloads brutos.

Máquina de estados: created → sending/open → observed/closed → sealed no acumulador. Um request pode selar com tentativas abertas; elas entram com os desconhecidos correspondentes. Escopo não terminado marca scopeComplete false. Após sealed, callbacks não mudam memória persistida nem outro request.

A porta deve suportar:
- abrir/fechar escopo com confirmação explícita de completude;
- iniciar tentativa somente no envio e devolver um handle local;
- projetar usage em tentativa existente sem repetir soma;
- finalizar tentativa, mantendo conhecidos recebidos antes de erro;
- selar um único agregado imutável.

Os nomes de métodos são detalhes futuros, mas a propriedade por handle e o fechamento idempotente são obrigatórios. A porta opcional segue as convenções de observe: falha de observador não deve repetir negócio. Se coleta falhar, marcar cobertura incompleta; falha de persistência segue o erro atual da 016.

## 4. Persistência proposta: request_usage

Relação: requests 1 → 0..1 request_usage por request_id, com FK e primary key. Ausência é legado, nunca equivalente ao registro explícito de consumo zero.

| Coluna lógica | Validação/constraint planejada |
|---|---|
| request_id | TEXT PRIMARY KEY NOT NULL REFERENCES requests(request_id); ID já validado do snapshot |
| version | INTEGER NOT NULL CHECK version = 1 |
| scope_complete | INTEGER NOT NULL CHECK IN (0,1) |
| attempts | INTEGER NOT NULL CHECK >= 0 e <= MAX_SAFE_INTEGER |
| prompt_known, completion_known, total_known | INTEGER NOT NULL CHECK >= 0 e <= MAX_SAFE_INTEGER |
| prompt_unknown, completion_unknown, total_unknown | INTEGER NOT NULL CHECK >= 0 e <= attempts |
| cost_known_usd | TEXT NOT NULL; formato decimal e limite estrutural verificados no DDL e schema Zod |
| cost_unknown | INTEGER NOT NULL CHECK >= 0 e <= attempts |

DDL final deve aplicar CHECK aos domínios fechados, tipo/intervalo e invariantes de zero, testar inserção direta inválida e usar bind para todo valor externo. Validar formato monetário completo no schema de aplicação e rejeitar no read qualquer linha inválida; a checagem estrutural SQL não deve ser apresentada como regex perfeita. A representação intermediária do número finito pode ter até 324 casas decimais; dimensionar limites sem perder valores pequenos legítimos. Não incluir SQL gerado com valores do usuário.

Criação idempotente e validação de compatibilidade da tabela nova; não usar versionamento global que conflite com outras features. O índice temporal é objeto adicional, sem mudança em requests/trace_events. Se houver schema incompatível, falhar sanitizado sem reset.

saveFinal(snapshot, usage?) grava tudo atomicamente. A extensão não contém request duplicado: o request_id vem do snapshot. Idempotência compara também presença/ausência e conteúdo do uso. Um request legado não recebe novo uso em regravação; uso divergente ou extensão ausente inesperada não é reparada silenciosamente. get(id) ignora a extensão no formato público.

### Representação física implementada

As colunas acima descrevem os campos lógicos; a implementação materializa request_id e usage_json em tabela STRICT. O JSON contém RequestUsage v1 completo. CHECKs derivados somente do schema estático verificam os tipos/constantes/intervalos, presença de componentes, unknownAttempts <= attempts, zero quando não houve tentativa e estrutura básica do decimal. O schema Zod aplica também formato decimal canônico e rejeição de chaves extras no save/read. JSON corrompido além das restrições estruturais falha sanitizado na leitura, sem ser interpretado como legado.

Os DDL base não mudaram; request_usage possui PK/FK por request_id, sem PRAGMA user_version global. O índice de expressão requests_finished_jd foi comprovado e os Stores implementam paridade numérica no corte definitivo. Capacidade structuredUsage é distinta de instrumented para garantir incompletude em adapters antigos.

## 5. Projeção legada

Para uma linha sem request_usage:
- attempts e completude histórica não são conhecidos; não reconstruir pelo trace.
- promptTokens válido do snapshot é subtotal do grafo, summaryPromptTokens válido é subtotal auxiliar separado, segundo a inspeção atual. Somar somente os campos válidos uma vez; null não fornece parcela conhecida.
- O knownSum de prompt aproveita essas parcelas. O total completo de prompt continua null e unknownRequests aumenta uma vez: o histórico não certifica captura integral por tentativa.
- completion/total têm knownSum zero e cobertura incompleta; não representar esses zeros como totais completos.
- cost tem knownSum "0" e cobertura incompleta. Nem modelUsed :free, nem mode local, nem llmCalls de uma métrica parcial certificam uso total gratuito no legado.
- A adaptação é somente leitura; não cria side table, não muda métricas/GET individual e não consulta provedor.

G-1 exige revisão da abordagem conservadora. G-3 exigia regressão comprovando que os dois subtotais de entrada não se sobrepõem. A prova foi executada com grafo de 10 tokens (3 de roteamento + 7 de resposta) e resumo independente de 20 tokens; o adaptador foi habilitado conservadoramente, conforme evidências.

## 6. Cobertura e agregação

Para um componente c de um request novo:
- known(c) = parcela conhecida acumulada.
- incomplete(c) = !scopeComplete OU unknownAttempts(c) > 0.
- completeTotal(c) = incomplete(c) ? null : known(c).

Para um bucket:
- knownSum = soma das parcelas conhecidas de todos os requests.
- unknownRequests = quantidade de requests incompletos naquele componente, contada uma vez por request mesmo com várias tentativas desconhecidas.
- total = unknownRequests > 0 ? null : knownSum.
- Conjunto vazio: knownSum 0 (ou "0"), total igual ao zero e unknownRequests 0.

Contagens total = succeeded + error + cancelled, com error mapeado apenas de failed. Cada request participa uma vez do global, de um bucket de rota e de um bucket de modelo final. UnknownRequests e knownSum reconciliam entre buckets de cada dimensão e o global. Nunca somar global, byRoute e byModel entre si: são visões dos mesmos requests.

Durações incluem todos os outcomes. p50/p95 são os elementos das posições ceil(0.50*n) e ceil(0.95*n), indexadas a partir de 1, na ordenação numérica. Vazio produz null; groups vazios não são criados.

## 7. Precisão e dados inválidos

- Tokens e contagens: somar com checagem de inteiro seguro. Overflow gera StatusAggregationError no GET, em vez de devolver número arredondado; na captura, impossibilidade de certificar um componente deve marcar sua cobertura incompleta, preservando outras parcelas.
- Custo: converter cada number finito validado para a forma decimal equivalente a Number.toString(), expandir expoente e somar coeficientes/escalas com bigint; serializar canônico sem arredondar por bucket. Não prometer recuperar mais precisão que a recebida no JSON.
- Não exigir total_tokens = prompt_tokens + completion_tokens: a origem pode reportar detalhes próprios. Não somar reasoning/cached tokens de novo.
- Dados externos inválidos afetam somente seu componente. Linha persistida corrompida, schema inválido ou falha de SQL é erro sanitizado, não dado legado, parcial fictício ou conjunto vazio.
- Datas: relógio/limites públicos são ISO UTC canônicos com milissegundos. Candidatos SQLite são cortados definitivamente pela comparação numérica inclusiva; Store em memória usa a mesma semântica.
