# Design

## Context

O projeto `frontend-e2e` usa Playwright por meio de `playwright.config.mts`; não há `cypress.config.ts`, arquivo de suporte do Cypress nem specs `.cy.ts`. O workspace já contém alterações locais que adicionam Cypress 16, `@nx/cypress` 24.1 e o plugin correspondente, porém tanto o plugin Playwright quanto o Cypress estão configurados com o target `e2e`. A aplicação registra apenas `/` e `/dashboard`; `/event/new` ainda não existe.

O Cypress recomenda `baseUrl` com navegação relativa e o plugin atual do Nx infere tarefas a partir do arquivo de configuração. A restrição deste trabalho prevalece sobre a recomendação geral de seletores `data-*`: os testes devem usar `id`, `name` ou `class` e somente comandos/assertions tradicionais.

## Goals / Non-Goals

**Goals:**

- Fazer o Nx descobrir uma suíte Cypress no projeto `frontend-e2e` sem remover ou quebrar o runner Playwright.
- Manter os dois cenários independentes, determinísticos e legíveis, exercitando a interface real em `/event/new`.
- Verificar a validação HTML5 sem depender do texto localizado do balão nativo do navegador.
- Deixar explícito quando a execução está bloqueada pela ausência da funcionalidade de eventos.

**Non-Goals:**

- Implementar a rota, o formulário, a persistência ou a API de eventos.
- Migrar ou remover os testes Playwright existentes.
- Adicionar comandos customizados, integração com IA, geração automática de testes ou bibliotecas além do Cypress/Nx já adicionados.
- Simular sucesso com interceptação de rede; o cenário deve atravessar a submissão real exposta pela aplicação.

## Decisions

- **Separar os targets inferidos.** Manter o Playwright como `e2e` e renomear o target do plugin Cypress para `cypress-e2e`, com nomes coerentes para abertura interativa e CI. Isso evita a colisão atual sem alterar o runner já existente. A alternativa de substituir o Playwright foi descartada por ampliar o escopo e apagar cobertura existente.
- **Configurar o Cypress dentro de `frontend-e2e`.** Criar `frontend-e2e/cypress.config.ts` com o preset do Nx, `cypressDir` apontando para `src`, `baseUrl` em `http://localhost:4200` e comandos de servidor do app `frontend`. A configuração deve iniciar `frontend:serve` no uso local e `frontend:serve-static` no fluxo de CI, seguindo o modelo de tarefas inferidas do Nx. Uma configuração Cypress na raiz foi descartada porque separaria o runner do projeto E2E que o possui.
- **Isolar tipos, suporte e lint dos dois runners.** Incluir a spec e o suporte Cypress na configuração TypeScript aplicável e limitar regras específicas de Playwright aos arquivos Playwright. Se a configuração compartilhada produzir conflito de globais, usar uma configuração TypeScript específica do Cypress em vez de enfraquecer a checagem dos dois runners.
- **Adotar um contrato simples de seletores.** O teste procurará os quatro controles por atributos convencionais e estáveis, preferencialmente `[name="name"]`, `[name="address"]`, `[name="capacity"]` e `[name="date"]`, e o envio por `button[type="submit"]`. Caso a tela futura exponha `id` equivalentes, os seletores podem refletir o DOM real sem introduzir `data-*` ou seletores por estrutura visual.
- **Confirmar o caminho de sucesso pela interface.** O cenário válido visitará `/event/new`, preencherá nome, endereço, capacidade e uma data futura em formato ISO, enviará o formulário e exigirá uma confirmação visível compatível com “Evento cadastrado com sucesso”. Uma asserção de texto foi escolhida porque respeita o conjunto de comandos solicitado e confirma retorno perceptível ao usuário; verificar apenas o clique não provaria a submissão.
- **Validar HTML5 por estado, não pelo balão do navegador.** Após clicar no submit vazio, a suíte localizará os controles `:invalid`, verificará a quantidade esperada e confirmará em cada obrigatório a propriedade `validationMessage` não vazia usando `should()`. O balão nativo não integra o DOM e seu texto varia com navegador e idioma; por isso não será buscado com `cy.contains()` nem comparado literalmente.
- **Usar somente a API tradicional necessária.** A spec ficará restrita aos comandos built-in de navegação e interação (`cy.visit()`, `cy.get()`, `cy.contains()`, `type()`, `click()` e `should()`), sem `cy.prompt()`, agentes, plugins de IA, comandos customizados ou abstrações externas. Cada `it` visitará a rota por conta própria.

## Risks / Trade-offs

- **[A rota e o formulário ainda não existem]** → Criar e validar a descoberta da suíte, mas registrar a execução integrada como bloqueada até que `/event/new` ofereça os campos, submit e confirmação definidos; não criar uma tela falsa nem enfraquecer as asserções.
- **[O DOM futuro pode usar outros nomes de atributos ou outra confirmação]** → Alinhar o contrato da tela aos seletores e ao retorno visível antes de executar o teste; mudanças posteriores devem atualizar o teste e a interface de forma coordenada.
- **[Targets `e2e` colidem entre plugins Nx]** → Dar nome exclusivo ao target Cypress e inspecionar o grafo/projeto resolvido antes de rodar a suíte.
- **[Tipos e regras dos dois runners podem se sobrepor]** → Escopar includes e overrides por padrão de arquivo, preservando as verificações de Playwright e Cypress.
- **[A validação nativa é localizada e parcialmente controlada pelo navegador]** → Verificar `:invalid` e `validationMessage` não vazia, sem exigir uma frase específica.
- **[O teste usa backend real e pode deixar dados]** → Usar dados de teste claramente identificáveis e um nome com sufixo único quando a aplicação impuser unicidade; não adicionar interceptação que transforme o cenário em teste simulado.

## Migration Plan

1. Ajustar os nomes de targets do plugin Cypress sem tocar nas alterações locais de dependências.
2. Adicionar a configuração, o suporte e o escopo TypeScript/lint do Cypress em `frontend-e2e`.
3. Adicionar a spec de cadastro de eventos e confirmar que o Nx a descobre no target `cypress-e2e`.
4. Verificar que o target Playwright `e2e` continua resolvido e executar lint/checagem de tipos dos arquivos afetados.
5. Executar a spec quando `/event/new` estiver disponível; enquanto isso, relatar explicitamente o pré-requisito ausente.

O rollback consiste em remover os arquivos Cypress adicionados e restaurar somente as opções de target alteradas nesta mudança, preservando as dependências e edições preexistentes do usuário.
