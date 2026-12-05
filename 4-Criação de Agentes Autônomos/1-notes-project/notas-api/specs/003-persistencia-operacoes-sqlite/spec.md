# Especificação 003 — Persistência real de operações

Status: implementação ampliada em 2026-10-23 após autorização para prosseguir. Modelos e cenário Mercadinho definidos localmente. Revisão humana final e comparação com as seis regras externas ainda pendentes.

Referência: [constituição](../constitution.md).

## 1. Contexto/problema

Operações de serviços, alertas, incidentes e runbooks devem persistir entre execuções, usando SQLite local. O usuário solicita preservar os contratos atuais do OpsPilot e o cenário Mercadinho, mantendo mocks reproduzíveis para testes e benchmarks.

O checkout inicialmente continha tarefas e persistência JSON. Após o usuário fornecer a referência de incidentes e autorizar prosseguir, esta feature acrescentou interface OpsStore, modelos operacionais, store SQLite, mock, tools, composição e CLI própria. Não migra tarefas JSON.

## Decisões consolidadas — 2026-10-23

### Extensão HTTP solicitada pelo usuário

O usuário autorizou implementar POST /chat com corpo {message} e resposta contendo answer, usando como referência a frase "o p99 do checkout passou de 2 segundos, abra um incidente sev2". O servidor atual passa a compor as operações SQLite e disponibilizar um interpretador local limitado, sem chave de API e sem afirmar integração com IA.

- **RF-14:** POST /chat deve validar mensagem textual de 1 a 2000 caracteres e responder com answer textual, action, data e mode local. Ordens claras devem usar as tools existentes; mensagem não suportada, incompleta ou ambígua deve pedir esclarecimento sem mutação.
- **RF-15:** A frase de referência deve abrir um incidente sev2 do checkout no banco configurado em OPSPILOT_DB, comunicando sucesso somente após persistir. Não se deve afirmar que a métrica p99 foi consultada: ela é contexto informado pelo usuário.
- **RF-16:** O chat deve manter limites de corpo HTTP e tradução de erros, preservar as rotas de tarefas e fechar a conexão operacional no encerramento do servidor. Aceitar application/json e, exclusivamente em /chat, JSON bruto com media type ausente ou application/x-www-form-urlencoded para compatibilidade com curl -d; não aceitar formulário codificado como JSON.
- **CA-14:** Quando a frase original for enviada a POST /chat, o sistema deve retornar answer com confirmação e um incidente persistido com serviço checkout e severidade sev2.
- **CA-15:** Quando uma ordem de mutação for negada, condicional, incompleta ou contiver serviços/severidades ambíguos, o sistema deve pedir esclarecimento sem alterar incidentes.
- **CA-16:** Quando JSON, mensagem, método, media type ou tamanho forem inválidos, o sistema deve retornar erro HTTP apropriado sem comunicar sucesso e preservar os contratos anteriores de /tasks.
- **RF-17:** O campo answer deve apresentar listas legíveis em Markdown: incidentes com ID, título, serviço, severidade, estado, datas e resumo disponível; alertas com identificação e estado; serviços com tier e estado cadastrado; runbooks com orientações numeradas. Tratar vazio, singular/plural e distribuição por serviço sem inferir causas/medições. Confirmações devem exibir ID e campos relevantes. Manter action/data/mode e severidades canônicas.
- **CA-17:** Quando o usuário perguntar quais incidentes estão abertos, o sistema deve informar quantidade, listar os campos relevantes de cada registro e resumir os serviços envolvidos. Sem registros, deve informar ausência claramente. Outras operações devem apresentar detalhes equivalentes e próximos comandos explícitos, sem implicar execução automática ou memória conversacional.

- O [modelo](./data-model.md) e os [contratos](./contracts/README.md) detalham os novos campos, enums e comportamentos. Tipos ausentes foram definidos localmente com autorização para prosseguir, sem atribuí-los a código externo.
- Cenário Mercadinho: checkout/payments/auth/catalog/inventory, seis alertas e três runbooks. A fixture compartilhada é a fonte canônica local; não se afirma reproduzir um mock externo não disponibilizado.
- Serviço ausente gera ServiceNotFoundError; serviço conhecido sem runbook retorna null. Incidente ausente gera IncidentNotFoundError; resolução repetida preserva a primeira data/resumo; resumo omitido é null.
- mitigated permanece entre os estados conforme a referência enviada. all inclui mitigados; os filtros open/resolved selecionam somente seu respectivo estado.
- Tools expõem description/inputSchema/execute em registro local, sem integração presumida com SDK/modelo remoto. Composição injeta SQLite, e benchmark injeta mock determinístico.
- Seis critérios locais de descrição: finalidade, quando usar, entradas, saídas, efeitos e limites/erros. O texto das seis regras externas continua ausente e sua equivalência não foi verificada.

## 2. User Stories

- Como operador, quero recuperar serviços, alertas e incidentes após reiniciar a aplicação, para continuar o atendimento sem perder histórico.
- Como operador, quero listar incidentes por estado e consultar runbooks por serviço, para orientar o diagnóstico e a resolução.
- Como desenvolvedor, quero um cenário inicial reproduzível e testes isolados, para validar as operações sem depender de arquivos compartilhados.

## 3. Requisitos funcionais

- **RF-1:** A aplicação deve persistir serviços, alertas, incidentes e runbooks em SQLite e recuperar alterações confirmadas após reiniciar.
- **RF-2:** A configuração deve aceitar `OPSPILOT_DB`, usar `./data/opspilot.db` na ausência da variável e aceitar `:memory:` nos testes.
- **RF-3:** As quatro tabelas solicitadas (`service`, `alerts`, `incidents`, `runbook`) devem espelhar os tipos operacionais existentes, com `resolved_at` e `summary` anuláveis em incidentes. Os valores permitidos de campos fechados, incluindo tier, severity e status, devem corresponder ao domínio e ser protegidos por CHECK.
- **RF-4:** A inicialização do esquema deve ser idempotente, permitindo reabrir um banco existente sem apagar dados.
- **RF-5:** O seed Mercadinho deve conter os cinco serviços e seis alertas do mock de referência, sendo três firing e três resolved, além dos runbooks de checkout, payments e auth. A reaplicação não deve duplicar registros nem sobrescrever alterações operacionais confirmadas.
- **RF-6:** A abertura e resolução de incidentes devem manter os contratos de domínio existentes; a resolução deve preservar o instante e o resumo registrados, recuperáveis em consultas posteriores.
- **RF-7:** A tool `list_incidents` deve aceitar somente `open`, `resolved` e `all`, com padrão `open`, retornando apenas os incidentes correspondentes.
- **RF-8:** A tool `consultar_runbook` deve aceitar um serviço e retornar seu runbook; o comportamento para serviço desconhecido ou sem runbook deve ser definido antes da aprovação.
- **RF-9:** As descrições das tools existentes e novas devem seguir as seis regras de referência. `open_incident` deve explicitar quando usar; todos os campos de entrada devem ter `.describe()` e valores fechados devem usar enums.
- **RF-10:** A composição da aplicação deve fornecer o armazenamento SQLite pela interface operacional existente. O mock em memória deve continuar disponível para testes e benchmarks com cenários reproduzíveis.
- **RF-11:** Dados locais devem permanecer ignorados pelo Git. O repositório já possui `/data/` no arquivo de exclusões.
- **RF-12:** Toda consulta deve usar prepared statements, sem SQL concatenado. Entradas externas continuam validadas nas fronteiras, conforme a constituição.
- **RF-13:** A suíte deve cobrir seed idempotente, abertura, listagem, resolução, filtros e rejeição por CHECK usando SQLite `:memory:`. Os testes existentes das tools devem executar também sobre esse armazenamento, preservando os cenários do benchmark em mock.

Restrições técnicas fornecidas pelo usuário: implementação chamada `SqliteOpsStore`, no caminho solicitado `src/store/sqlite-ops-stores.ts`, com `node:sqlite` e `DatabaseSync`. O nome exato da interface deve ser conferido no código OpsPilot: o pedido menciona `OpsSotre`, possivelmente referindo-se a `OpsStore`. Estes nomes não existem no checkout atual e não constituem novos contratos aprovados.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1, RF-2):** Quando a aplicação reiniciar usando o mesmo banco em arquivo após confirmar uma alteração, o sistema deve recuperar os dados alterados.
- **CA-2 (RF-2):** Quando `OPSPILOT_DB` não estiver definido, o sistema deve usar o caminho padrão; quando um caminho for informado, deve usar esse banco.
- **CA-3 (RF-3, RF-4):** Quando um banco for inicializado repetidamente, o sistema deve manter as quatro tabelas e os dados existentes sem duplicação ou perda.
- **CA-4 (RF-5):** Quando o seed for aplicado a um banco novo, o sistema deve disponibilizar cinco serviços, três alertas firing, três resolved e os três runbooks solicitados.
- **CA-5 (RF-5):** Quando o seed for reaplicado após alterações operacionais, o sistema deve preservar essas alterações e não duplicar os registros de referência.
- **CA-6 (RF-6):** Quando um incidente válido for aberto e depois resolvido, o sistema deve permitir consultar seu estado final, instante de resolução e resumo, conforme os contratos de domínio revisados.
- **CA-7 (RF-7):** Quando `list_incidents` receber `open`, `resolved` ou `all`, o sistema deve retornar respectivamente os abertos, os resolvidos ou ambos; quando o filtro for omitido, deve retornar somente os abertos.
- **CA-8 (RF-7):** Quando a tool receber um filtro fora do enum, o sistema deve rejeitar a entrada sem alterar o banco.
- **CA-9 (RF-8):** Quando um serviço com runbook cadastrado for consultado, o sistema deve retornar o runbook correspondente sem alterar dados.
- **CA-10 (RF-3):** Quando uma gravação tentar usar valor inválido em um campo fechado, o banco deve rejeitá-la por CHECK e preservar os registros válidos.
- **CA-11 (RF-9):** Quando os schemas e descrições das tools forem inspecionados, o sistema deve apresentar descrições em todos os campos, enums nos campos fechados e orientação de uso de `open_incident`, conforme as seis regras confirmadas.
- **CA-12 (RF-10, RF-13):** Quando os testes das tools executarem com SQLite `:memory:`, o sistema deve preservar seus comportamentos esperados e isolar os dados entre testes; quando o benchmark executar com mock, deve reproduzir seus cenários.
- **CA-13 (RF-11, RF-12):** Quando as alterações forem revisadas, o projeto deve manter os dados locais ignorados e todas as consultas parametrizadas por prepared statements, sem concatenação SQL.

## 5. Fora de escopo

- Planejamento, tarefas e implementação antes da revisão humana desta especificação.
- Migração das tarefas JSON, alteração da API/CLI de tarefas ou criação presumida de todo o OpsPilot.
- Servidor de banco externo, ORM, hospedagem, autenticação e interface gráfica.
- Atribuir os novos tipos/seed a um mock externo ausente ou afirmar cumprimento de seis regras externas desconhecidas.

## 6. Questões em aberto

- **Q-1 consolidada:** referência de incidentes fornecida e restante do domínio criado localmente após autorização para prosseguir.
- **Q-2:** Qual é o texto ou a localização das seis regras para descrever as tools?
- **Q-3 consolidada:** erros para serviço/incidente ausente, runbook null para serviço conhecido sem conteúdo, resolução idempotente e resumo opcional conforme decisões acima.
