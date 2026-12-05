# Plano técnico — Feature 001: gerenciamento de tarefas

Spec de origem: [001-gerenciamento-de-tarefas.md](./spec.md).
Referência obrigatória: [constituição](../constitution.md).

Status: plano consolidado após aprovação de Q-1, Q-2 e Q-3 pelo usuário em 2026-10-18 ("sim para todas"), incluindo memória no servidor e CLI cliente HTTP. A solicitação posterior "Pode finalizar todas as trefas" autorizou concluir as fatias restantes em sequência. Implementação concluída e entregue para revisão final, com evidências no arquivo de tarefas.

## 1. Arquitetura

Manter Node.js 22, TypeScript ESM com strict, validação Zod nas fronteiras, HTTP nativo e testes com node:test via tsx. A execução e o progresso estão registrados no arquivo de tarefas.

O núcleo seguirá o fluxo adaptador HTTP/CLI → Service → Store. O domínio conterá tipos, validações e erros, sem I/O; o service não importará a camada HTTP. Construir as dependências nos pontos de composição, permitindo instâncias isoladas nos testes.

### Arquivos previstos

Os caminhos abaixo são relativos à raiz da aplicação e refletem os arquivos implementados.

| Arquivo | Responsabilidade |
| --- | --- |
| `src/domain/task.ts` | Modelo Task, estados, filtros e schemas de entrada compartilhados. |
| `src/domain/errors.ts` | Classes de erros previsíveis, sem conhecimento de HTTP ou códigos de saída. |
| `src/domain/validate.ts` | Converter falhas de schemas em ValidationError com detalhes públicos. |
| `src/store/task-store.ts` | Interface de armazenamento: inserir, buscar por ID, listar, atualizar estado e remover. |
| `src/store/in-memory-task-store.ts` | Implementação em memória no servidor. Retornar cópias para impedir alterações externas acidentais. |
| `src/service/task-service.ts` | Casos de uso de criação, listagem, conclusão e remoção; depende da interface de store e de um gerador de identificadores injetado. |
| `src/http/server.ts` | Criar servidor sem iniciar a escuta automaticamente, receber service por injeção e despachar rotas. |
| `src/http/task-routes.ts` | Ler e validar entradas, chamar casos de uso e produzir respostas HTTP. |
| `src/http/errors.ts` | Traduzir erros de validação/domínio em respostas HTTP; ocultar detalhes internos de falhas inesperadas. |
| `src/http/body.ts` | Ler JSON com limite de 16 KiB durante o recebimento. |
| `src/cli.ts` | Interpretar argumentos, validar entradas, apresentar resultados e definir códigos de saída. |
| `src/cli/task-client.ts` | Acessar o servidor por HTTP, validar respostas e comunicar falhas de transporte. |
| `src/cli/arguments.ts` | Interpretar e validar os comandos e suas opções, sem executar I/O. |
| `src/entrypoint.ts` | Distinguir execução direta de importação para testes. |
| `src/index.ts` | Compor store, service e servidor; iniciar e encerrar a aplicação. |
| `src/**/*.test.ts` | Testes junto às responsabilidades verificadas. |

### Arquitetura aprovada em Q-1

Uma store em memória pertence ao processo que a criou. Invocações independentes da CLI não compartilham automaticamente a memória do servidor nem preservam tarefas entre comandos.

- O servidor será proprietário da store compartilhada e volátil; a CLI será cliente HTTP. O caminho completo será CLI → HTTP → Service → Store. A CLI valida os argumentos e o servidor valida novamente a entrada recebida. Regras de negócio permanecem centralizadas no service.
- Reiniciar o servidor apaga as tarefas. Persistência durável e coleções separadas estão fora desta implementação.
- Sem servidor disponível, a CLI comunica erro; não cria armazenamento alternativo por invocação.

Essa composição foi aprovada explicitamente pelo usuário ao responder Q-1.

## 2. Modelos de dados

### Entidade e entradas

| Modelo | Campos e regras |
| --- | --- |
| Task | `id`: identificador único; `title`: texto; `status`: `open` ou `done`. Não incluir datas ou campos adicionais sem necessidade da spec. |
| CreateTaskInput | Somente `title`; criação sempre define o estado inicial como `open`. |
| ListTasksInput | `filter`: `all`, `open` ou `done`; ausência equivale a `all`. |
| TaskIdInput | Identificador da tarefa a concluir ou remover. |

Propor UUID para o identificador, produzido no ponto de composição por um gerador injetado no service. Testes poderão usar um gerador determinístico. O domínio não gera aleatoriedade nem executa I/O.

### Validação Zod

- Usar schemas de objetos estritos para rejeitar campos desconhecidos e evitar aceitar estado ou ID definidos pelo cliente na criação.
- Validar identificadores como UUID e representar estados e filtros por enums.
- Aplicar safeParse nas fronteiras e converter suas falhas em um erro de validação com campos e mensagens, sem expor o objeto interno do Zod como contrato público.
- Derivar tipos das saídas dos schemas para manter validação e TypeScript consistentes.
- Aparar espaços nas extremidades e aceitar título de 1 a 120 caracteres, com repetidos permitidos. Métrica técnica: unidades UTF-16, conforme o tamanho de strings JavaScript; caracteres visuais podem ocupar mais de uma unidade. Cobrir limites e Unicode nos testes. Aplicar explicitamente `title.length <= 120`: a versão instalada do Zod mede o limite nativo em pontos de código Unicode.
- Atribuir `all` quando o filtro estiver ausente; filtro presente, vazio ou desconhecido não recebe esse valor automaticamente.

Erros de domínio previstos: ValidationError e TaskNotFoundError. Concluir uma tarefa já concluída retorna sucesso e não requer erro específico. Não adicionar classes para condições que não existam no contrato aprovado.

## 3. Contratos

Os nomes, formatos e códigos abaixo detalham as regras aprovadas em Q-1, Q-2 e Q-3.

### HTTP

| Operação | Rota | Entrada | Sucesso |
| --- | --- | --- | --- |
| Criar | `POST /tasks` | JSON com `title`. | 201, objeto Task. |
| Listar | `GET /tasks?filter=all\|open\|done` | Filtro de consulta único. | 200, array de Task; array vazio quando não houver resultados. |
| Concluir | `PATCH /tasks/:id/complete` | ID no caminho; sem corpo. | 200, Task com estado `done`. |
| Remover | `DELETE /tasks/:id` | ID no caminho; sem corpo. | 204, sem corpo. |

Respostas com conteúdo usam JSON. Erros terão um objeto `error` com `code`, `message` e, para validação, uma lista opcional `details` com campo e motivo.

- 400: JSON malformado, entrada inválida, ID malformado, parâmetros repetidos ou desconhecidos.
- 404: rota ou tarefa inexistente, com códigos de erro distintos para cada caso.
- 405: método não permitido em rota reconhecida, informando os métodos aceitos.
- 413: corpo acima do limite técnico proposto de 16 KiB, medido durante a leitura, antes da validação de domínio.
- 415: criação com tipo de conteúdo diferente de JSON.
- 500: falha inesperada, com mensagem pública genérica e sem stack trace.

Na conclusão repetida, retornar 200 com a tarefa inalterada. Na remoção, excluir definitivamente tanto tarefas `open` quanto `done`. Repetir a remoção retorna erro de tarefa inexistente. Não acrescentar restauração, reabertura ou remoção em lote.

### CLI

Comandos propostos, executados na raiz da aplicação:

| Operação | Comando | Saída de sucesso |
| --- | --- | --- |
| Criar | `npm run cli -- create --title "Comprar pão"` | Task em JSON. |
| Listar | `npm run cli -- list --filter open` | Array de Task em JSON. |
| Concluir | `npm run cli -- complete <id>` | Task em JSON. |
| Remover | `npm run cli -- remove <id>` | Objeto JSON com `id` e confirmação `removed: true`. |

O processo da CLI escreverá resultados em stdout e erros em stderr. Código de saída 0 para sucesso, 2 para argumentos inválidos e 1 para falha de domínio ou comunicação. Comandos, opções desconhecidas, argumentos ausentes e opções repetidas devem falhar claramente. Omitir o filtro equivale a `all`.

A CLI cliente HTTP usará o endereço padrão local `http://127.0.0.1:3000` e a opção global `--base-url` para testes e outras instâncias. Servidor indisponível deve gerar erro de comunicação; a CLI nunca deve iniciar uma store isolada como alternativa. Validar também as respostas recebidas antes de apresentá-las e distinguir resposta inválida de falha de domínio.

## 4. Decisões, trade-offs e riscos

| Tema | Proposta e consequência |
| --- | --- |
| Q-1: dados e interfaces | Aprovado: memória no servidor e CLI cliente HTTP. A coleção é compartilhada e apagada no reinício; a CLI depende de servidor ativo. |
| Q-2: título | Aprovado: título obrigatório de 1 a 120 após aparar espaços, permitindo repetidos. A métrica UTF-16 está documentada no modelo. |
| Q-3: operações | Aprovado: filtro padrão `all`, conclusão idempotente, remoção definitiva de ambos os estados e erro para ID inexistente ou filtro inválido. |
| HTTP nativo | Cumpre a constituição e dispensa framework. Exige tratamento explícito de rotas, leitura limitada de corpo, JSON e encerramento de conexões. |
| Store por interface | Isola persistência e facilita testes. Evitar abstrações adicionais além dos casos de uso necessários. |
| Alterações de estado | Buscar e alterar a tarefa como operação consistente na store em memória; evitar efeitos parciais e mutações fora do service. Uma store persistente precisará rever concorrência. |
| Exposição da API | Como autenticação está fora de escopo, propor escuta local por padrão. Publicação remota não faz parte desta feature. |
| Compatibilidade | A constituição exige Node.js 22. Os tipos foram alinhados à linha 22 na tarefa 2; verificar as dependências e os checks nesse runtime. Não atualizar todas as dependências sem necessidade. |
| Guardrails | Verificar e preservar deny list e pre-commit exigidos pela constituição. Este plano não presume que estejam configurados e não autoriza comandos destrutivos no repositório. |

Arquivos existentes previstos para ajuste: [package.json](../../package.json) e lockfile correspondente para compatibilidade dos tipos; [tsconfig.json](../../tsconfig.json) para declarar os tipos do Node explicitamente; [README.md](../../README.md) para documentar os contratos, duração dos dados e modo de execução aprovados.

Q-1/Q-2/Q-3 foram resolvidas em 2026-10-18. Acompanhar execução e evidências em [tarefas](./tasks.md). A autorização posterior permite concluir todas as tarefas; a revisão humana final não é considerada realizada automaticamente.

Detalhes consolidados da execução: servidor local em 127.0.0.1:3000, com opção --port (0 permite porta temporária em testes); CLI com tempo limite de 5 segundos. SIGINT/SIGTERM encerram o servidor; em processos filhos, IPC permite encerramento cooperativo no Windows. O gerador de UUID é injetado e tem até cinco tentativas em caso de colisão, preservando a coleção; falha persistente ou UUID inválido gera TaskIdGenerationError, traduzido para 500 genérico. Esses mecanismos técnicos não alteram os contratos de negócio.

## 5. Estratégia de testes

Usar node:test com asserções de node:assert/strict e execução via tsx. Cada teste terá store própria; não depender de ordem, estado global ou um servidor iniciado manualmente.

| Nível | Cenários e vínculo com a spec |
| --- | --- |
| Domínio/validação | Título com tipo incorreto, ausente, vazio, só espaços e limites aprovados; campos extras; IDs inválidos; filtros aceitos e rejeitados. CA-1, CA-8, CA-10, CA-11 e CA-13. |
| Store | Inserção, busca, listagem, atualização e remoção isoladas; cópias defensivas; preservação das demais tarefas. CA-2 a CA-7 e CA-9. |
| Service | Criar como `open`, unicidade com gerador injetado, filtrar, concluir preservando ID/título, remover e não alterar dados em falhas. Cobrir CA-1 a CA-9. |
| HTTP | Exercitar requisições reais contra servidor em porta efêmera: sucesso, JSON inválido, tipo de conteúdo, tamanho do corpo, validação, rotas/métodos e tradução de erros. Verificar corpo e status. |
| CLI | Verificar interpretação de argumentos, stdout/stderr, códigos de saída, títulos com espaços, argumentos extras e falhas previsíveis. Executar processos reais nos testes de integração, sem depender das mensagens do npm. |
| Entre interfaces | Criar pela CLI, listar por HTTP, concluir por HTTP e verificar pela CLI, remover pela CLI e confirmar ausência por HTTP. Reiniciar o servidor e verificar coleção vazia. CA-17 e CA-18. |

Para integração HTTP, iniciar o servidor com porta 0, aguardar a escuta, obter a porta atribuída e registrar limpeza para fechar o servidor mesmo se o teste falhar. Encerrar também os processos filhos da CLI e aguardar sua saída; não usar pausas fixas como sincronização.

Cobrir os cenários de Q-3: filtro omitido, conclusão repetida, remoção de tarefa concluída, ID inexistente e repetição da remoção (CA-13 a CA-16). Testar que erros não alteram outras tarefas.

Critério de verificação durante a implementação: executar `npm run test` e `npm run typecheck` na raiz da aplicação sob Node.js 22, sem desativar testes ou tipos. Registrar resultados no arquivo de tarefas.

Documentação consultada via Context7: [Zod — schemas e validação](https://github.com/colinhacks/zod/blob/main/packages/docs/content/api.mdx), [Node.js 22 — HTTP](https://nodejs.org/docs/latest-v22.x/api/http.html), [Node.js 22 — portas e endereço do servidor](https://nodejs.org/docs/latest-v22.x/api/net.html), [Node.js 22 — test runner](https://nodejs.org/docs/latest-v22.x/api/test.html).

Referência adicional da implementação: [TypeScript — inclusão explícita de tipos](https://www.typescriptlang.org/tsconfig/types.html). A partir do TypeScript 6, o padrão de `types` é uma lista vazia; o projeto declara `node` para compilar os testes e APIs nativas.
    
## Documentos complementares

- [Pesquisa e decisoes](./research.md).
- [Modelo de dados](./data-model.md).
- [Contratos](./contracts/README.md).
- [Guia de validacao](./quickstart.md).
- [Exemplo TypeScript](./example.ts).
    
Estes documentos consolidam os artefatos existentes; sua criacao nao implica revisao humana ou implementacao concluida.
