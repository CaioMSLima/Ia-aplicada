# Tasks

## 1. Integração Cypress no projeto E2E

- [ ] 1.1 Criar `frontend-e2e/cypress.config.ts` e o suporte mínimo usando o preset do Nx, `baseUrl` local e os comandos de servidor do app `frontend`; renomear o target inferido do Cypress para `cypress-e2e` sem remover o target Playwright `e2e`, e verificar em `nx show project frontend-e2e` que ambos são resolvidos sem colisão.
- [ ] 1.2 Ajustar o escopo TypeScript e os overrides de lint para specs Cypress sem aplicar regras Playwright a `*.cy.ts`; verificar com a checagem TypeScript da configuração E2E e com `nx lint frontend-e2e`, preservando os arquivos Playwright existentes.

## 2. Cenários de cadastro de eventos

- [ ] 2.1 Criar `frontend-e2e/src/e2e/event-registration.cy.ts` com um cenário independente que visite `/event/new`, preencha Nome, Endereço, Capacidade e Data por seletores `name`, `id` ou `class`, envie por `button[type="submit"]` e confirme uma mensagem visível de sucesso; verificar que a spec compila sem comandos customizados, interceptações ou bibliotecas de IA.
- [ ] 2.2 Adicionar à mesma spec um cenário independente que visite `/event/new`, envie o formulário vazio e use `cy.get()`/`should()` para confirmar quatro controles `:invalid` e `validationMessage` não vazia, sem comparar texto localizado nem usar `then()`/`expect()`; verificar a tipagem e a descoberta do cenário pelo Cypress.

## 3. Verificação integrada

- [ ] 3.1 Validar o grafo Nx e listar os testes do target Playwright existente para confirmar que a introdução do Cypress não removeu nem renomeou `frontend-e2e:e2e`; registrar separadamente qualquer falha preexistente do teste Playwright desatualizado.
- [ ] 3.2 Executar `frontend-e2e:cypress-e2e` apontando para `event-registration.cy.ts` e registrar o resultado dos dois cenários; se `/event/new` continuar ausente, comprovar que a configuração e a spec foram carregadas, registrar o pré-requisito como bloqueio externo e não enfraquecer as asserções para obter um falso sucesso.

## Workflow follow-up

- Reexecutar os dois cenários e exigir resultado verde assim que a rota `/event/new`, os quatro controles obrigatórios, a submissão real e a confirmação visível estiverem disponíveis.
- Arquivar a mudança somente depois da revisão do plano, da aplicação e do tratamento explícito do pré-requisito externo.
