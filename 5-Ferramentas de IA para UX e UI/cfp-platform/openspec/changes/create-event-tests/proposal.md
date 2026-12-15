# Proposal

## Why

O fluxo de cadastro de eventos ainda não tem cobertura E2E tradicional com Cypress, deixando sem verificação automatizada tanto a submissão válida quanto a validação do formulário vazio. O workspace já possui dependências do Cypress em alterações locais, mas ainda não dispõe de configuração nem de uma spec executável no projeto `frontend-e2e`.

## What Changes

- Configurar o Cypress no projeto `frontend-e2e`, preservando a configuração Playwright existente e evitando colisão entre os targets inferidos pelo Nx.
- Adicionar `frontend-e2e/src/e2e/event-registration.cy.ts` com um cenário de cadastro válido e um cenário de envio do formulário vazio.
- Usar seletores CSS convencionais baseados em `id`, `name` ou `class` e comandos tradicionais do Cypress, sem bibliotecas externas de IA.
- Confirmar o sucesso por um retorno visível da interface e verificar a validação HTML nativa por controles `:invalid` com `validationMessage` não vazia.
- Tratar a existência da rota `/event/new`, de seus quatro campos obrigatórios e de um retorno observável de sucesso como pré-requisitos; a implementação da tela e da API de eventos não faz parte desta mudança.

## Capabilities

### New Capabilities

Nenhuma. Esta é uma mudança de configuração e cobertura de testes, sem introdução de comportamento de produto; por isso, a mudança declara `skip_specs: true`.

### Modified Capabilities

Nenhuma.

## Impact

A mudança afeta `frontend-e2e/` e, se necessário para separar os runners, os nomes de targets do plugin Cypress em `nx.json`. As alterações locais já existentes em `package.json`, `package-lock.json` e `nx.json` que adicionam `cypress` e `@nx/cypress` devem ser preservadas. A execução bem-sucedida depende de `/event/new`, que não existe no estado atual do frontend; portanto, a suíte poderá ser criada e descoberta antes de conseguir passar no fluxo integrado.
