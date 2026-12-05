# Plano técnico — Feature 002: armazenamento JSON da CLI

Spec de origem: [002-persistencia-json-cli.md](./spec.md).
Referência: [constituição](../constitution.md).

Status: opção A implementada: CLI independente com JSON em disco; API permanece em memória. As 15 tarefas foram concluídas, com 65 testes e typecheck aprovados pelo pre-commit no Node.js 22. Revisão humana final pendente.

## 1. Arquitetura

### Persistência local

Manter Node.js 22, TypeScript ESM strict, Zod e testes com node:test via tsx. O domínio continua sem I/O. Regras de criação, filtros, conclusão e remoção permanecem no service; somente a store acessa os arquivos de tarefas.

Propor uma JsonTaskStore que implemente o contrato de armazenamento existente, com operações assíncronas. Adaptar TaskStore para retornos Promise, TaskService para aguardar operações e adaptadores/testes afetados para aguardar seus resultados. A store em memória preserva seus resultados e cópias defensivas, atendendo à mesma interface assíncrona. Essa alteração transversal deve ser verificada também nos testes da feature 001.

Uma mutação segue a sequência: obter exclusividade sobre o arquivo, ler e validar o estado atual, calcular uma nova coleção sem alterar o estado confirmado, salvar a nova coleção e só então retornar sucesso. Ler o estado dentro da exclusividade impede que dois processos gravem alterações baseadas em uma mesma versão antiga. Listagens validam e retornam cópias sem criar o arquivo ou regravar os dados.

Para salvar, escrever um arquivo temporário exclusivo no mesmo diretório do destino, concluir a gravação e sincronizar o conteúdo antes de substituir o destino por renomeação. Não truncar nem apagar previamente o arquivo válido. Se a gravação ou a substituição falhar, retornar erro e limpar somente o temporário pertencente à operação. Não usar exclusão do destino como alternativa para contornar falhas de renomeação no Windows.

Propor exclusividade por arquivo de lock criado exclusivamente, envolvendo leitura, alteração e gravação. Se já houver lock, retornar StorageBusyError sem sobrescrever dados; não esperar indefinidamente nem remover locks de outros processos. Uma interrupção abrupta pode deixar lock órfão: documentar diagnóstico e recuperação manual após verificar que não há escritor ativo. Não implementar recuperação destrutiva automática.

O arquivo JSON é a fonte de verdade. Evitar cache persistente entre comandos, que poderia divergir de gravações feitas por outro processo. Ausência do arquivo de dados significa coleção vazia; erros de permissão, JSON vazio ou corrompido, diretório no lugar do arquivo e falhas de I/O não significam ausência. Criar o diretório de dados apenas quando necessário para uma mutação válida.

### CLI independente aprovada

Fluxo: CLI → TaskService → JsonTaskStore. A composição da CLI injeta a store e o gerador de IDs; os comandos funcionam sem servidor HTTP. A API mantém sua coleção em memória, separada da coleção da CLI.

Propor arquivo padrão `data/cli-tasks.json`, ancorado na raiz da aplicação, e opção CLI `--data-file <caminho>` para selecionar outro arquivo. Resolver caminhos personalizados relativos ao diretório de execução e normalizá-los antes de abrir dados e lock. Diretório atual diferente não deve alterar o arquivo padrão.

Neste caminho, propor rejeitar `--base-url` com uma mensagem clara, porque a CLI deixa de ser cliente HTTP. Não ignorar a opção silenciosamente e não introduzir seleção automática de modos ou sincronização entre coleções. A quebra de compatibilidade deve ser revisada junto com a decisão por CLI independente.

### Arquivos previstos

Caminhos relativos à raiz da aplicação. Implementar o modo local escolhido.

| Arquivo | Alteração proposta |
| --- | --- |
| `src/store/task-store.ts` | Tornar as operações assíncronas sem mudar seus resultados de negócio. |
| `src/store/in-memory-task-store.ts` | Adequar à interface assíncrona, preservando comportamento. |
| `src/store/json-task-store.ts` | Ler, validar e persistir tarefas com exclusividade e substituição segura. |
| `src/store/task-file-schema.ts` | Schema puro do documento JSON, versão e unicidade dos IDs. |
| `src/store/task-file.ts` | Encapsular operações de arquivo, temporário e lock; permitir injetar falhas nos testes. |
| `src/domain/errors.ts` | Erros de armazenamento sem dependências de filesystem ou HTTP. |
| `src/service/task-service.ts` | Aguardar a store e propagar falhas, sem executar I/O diretamente. |
| `src/cli.ts` | Traduzir erros; no caminho A, compor e chamar o service local. |
| `src/cli/arguments.ts` | No caminho A, validar `--data-file` e rejeitar opções incompatíveis. |
| `src/http/task-routes.ts` | Aguardar operações do service antes de responder, inclusive DELETE. |
| `src/**/*.test.ts` | Adaptar testes existentes e acrescentar persistência, falhas e concorrência. |
| `.gitignore` | Ignorar o diretório padrão de dados, incluindo temporários e locks, sem ignorar fixtures de teste. |
| `README.md` | Documentar o modo escolhido, arquivo padrão, configuração, erros e limites. |

Artefatos da feature 001 preservados como histórico; a spec 002 consolidada explicita a substituição das regras antigas aplicáveis à CLI.

## 2. Modelos de dados

### Documento persistido proposto

| Elemento | Contrato |
| --- | --- |
| Documento | Objeto estrito com `version` e `tasks`. |
| `version` | Literal numérico 1; versões desconhecidas são rejeitadas, sem migração automática. |
| `tasks` | Array de tarefas; vazio é válido, IDs duplicados são inválidos. |
| Tarefa | Objeto estrito com `id` UUID, `title` e `status` igual a `open` ou `done`. |
| Título armazenado | De 1 a 120 unidades UTF-16, já normalizado nas extremidades. Não transformar silenciosamente conteúdo lido. |

Usar schemas Zod estritos, validação segura e refinamento de unicidade. Reutilizar as regras de domínio, mas não aplicar automaticamente a transformação de trim do schema de entrada ao ler o arquivo: dados fora do formato canônico devem gerar erro, não uma correção silenciosa.

Separar falha de validação dos argumentos de falha do arquivo. Propor StorageReadError, StorageWriteError, StorageFormatError e StorageBusyError, com códigos públicos estáveis. Detalhes internos de I/O ficam fora das respostas públicas; o domínio não importa tipos ou módulos de filesystem.

O arquivo não guarda caminhos, configurações, segredos, dados de conexão ou novos atributos de tarefa. Arquivo vazio não é equivalente a documento com `tasks` vazio.

## 3. Contratos

### CLI

Manter `create --title`, `list [--filter all|open|done]`, `complete <id>` e `remove <id>`, com os mesmos formatos JSON de sucesso da feature 001. Preservar stdout para sucesso, stderr para erro, saída 0 para sucesso e 2 para argumentos inválidos. Erros de armazenamento usam saída 1, sem confirmação de sucesso.

| Decisão | Configuração e dependência |
| --- | --- |
| A: CLI independente | Opção proposta `--data-file <caminho>`; não precisa de servidor. `--base-url` gera erro de argumentos com orientação. |

Caminho vazio, opção repetida e valor ausente são inválidos. Falta de permissão ou impossibilidade de gravar são erros de armazenamento, não de parsing. Não emitir uma tarefa recém-criada ou confirmação de remoção antes de a gravação concluir.

### HTTP

Manter POST /tasks, GET /tasks, PATCH /tasks/:id/complete e DELETE /tasks/:id, seus corpos e status de sucesso. Nenhuma rota nova para arquivos ou configuração.

A API mantém a coleção volátil e seus erros HTTP existentes. Falhas de armazenamento são traduzidas pela CLI local para saída 1.

Não migrar automaticamente tarefas voláteis de processos já em execução. A implantação do modo persistente deve explicitar a coleção inicial e o arquivo escolhido, sem sobrescrever um arquivo existente.

## 4. Decisões e trade-offs

### Decisão confirmada

Opção A: JSON em disco para CLI independente, com `--data-file` e rejeição clara de `--base-url`.

| Tema | Proposta e consequência |
| --- | --- |
| JSON local | Simples de inspecionar, mas regrava a coleção inteira e não substitui banco de dados para grandes volumes. |
| I/O assíncrono | Evita bloquear o servidor durante acesso a disco; exige ajustar a interface, seus consumidores e testes. |
| Exclusividade | Evita perda de alterações entre processos cooperantes; operação concorrente pode falhar com erro de ocupado. Escritores externos não seguem o protocolo. |
| Substituição por temporário | Reduz risco de deixar o destino parcialmente escrito. Não prometer durabilidade absoluta diante de queda de energia ou garantias idênticas em todos os sistemas de arquivos. |
| Windows e diretórios sincronizados | Antivírus, arquivos abertos e sincronização podem impedir substituições. Testar no Windows e retornar falha preservando o destino; recomendar arquivo local não compartilhado entre máquinas. |
| Caminhos e locks | Normalizar caminhos antes do acesso. Acessar o mesmo arquivo por aliases/symlinks ou sincronização entre computadores não faz parte da garantia de exclusividade. |
| Arquivo inválido | Falhar sem substituir ou reparar automaticamente; recuperação manual conserva o conteúdo para diagnóstico. |
| Dados locais | Ignorar dados gerados no Git e preservar o pre-commit. A deny list do ambiente continua pendência separada; não criar política de comandos nesta feature. |

Executar apenas a opção A aprovada. A implementação não implica revisão humana final concluída.

## 5. Estratégia de testes (node:test)

Usar diretórios temporários exclusivos por teste e instâncias isoladas; nunca acessar o arquivo real de tarefas do usuário. Limpar apenas os diretórios criados pelo teste, com limites explícitos. Aguardar eventos de disponibilidade e término dos processos, sem pausas fixas.

| Nível | Cenários |
| --- | --- |
| Schema de arquivo | Documento válido/vazio, JSON malformado, arquivo vazio, campos extras, versão desconhecida, ID inválido/duplicado, título inválido e estado inválido. |
| Store JSON | Arquivo ausente, primeira criação, listagem sem escrita, leitura em nova instância, cópias defensivas, colisão de ID, conclusão repetida, remoção nos dois estados e preservação das demais tarefas. |
| Falhas de I/O | Injetar falhas ao ler, criar temporário, gravar, sincronizar e renomear. Verificar erro, ausência de sucesso e conteúdo anterior preservado; não depender só de chmod, que varia no Windows. |
| Exclusividade | Dois processos disputando o mesmo caminho: serialização efetiva ou erro de ocupado, sem perda silenciosa. Verificar lock existente, liberação normal e preservação de lock que não pertence à operação. |
| Service/adaptadores | Aguardar rejeições assíncronas; entradas inválidas não gravam; CLI não escreve sucesso e HTTP não responde 2xx após falha de persistência. |
| CLI real — caminho A | Criar, listar, concluir e remover em invocações separadas sem servidor; recuperar dados após encerrar processos; validar arquivo padrão e personalizado e rejeição de `--base-url`. |
| Regressão | Regras de título/filtros/erros, HTTP e store em memória continuam válidas. Atualizar apenas as expectativas de volatilidade e compartilhamento substituídas pela spec 002 aprovada. |

Cobrir CA-1 a CA-9 da spec após consolidação e CA-10. Cada tarefa futura com lógica deve ter testes relevantes. Na conclusão, executar `npm run test` e `npm run typecheck` sob Node.js 22, conferir os exemplos do README e registrar evidências. Este planejamento não executa código nem declara testes da feature 002 como aprovados.

Documentação consultada via Context7: [Node.js 22 — filesystem](https://nodejs.org/docs/latest-v22.x/api/fs.html) para gravação, sincronização e renomeação; [Zod — schemas e refinamentos](https://github.com/colinhacks/zod/blob/main/packages/docs/content/api.mdx) para validação estrita sem transformações silenciosas. O protocolo de exclusividade e substituição acima é uma proposta de desenho para este projeto, não uma garantia universal fornecida pelas bibliotecas.
    
## Documentos complementares

- [Pesquisa e decisoes](./research.md).
- [Modelo de dados](./data-model.md).
- [Contratos](./contracts/README.md).
- [Guia de validacao](./quickstart.md).
- [Exemplo TypeScript](./example.ts).
    
Estes documentos consolidam os artefatos existentes; sua criacao nao implica revisao humana ou implementacao concluida.
