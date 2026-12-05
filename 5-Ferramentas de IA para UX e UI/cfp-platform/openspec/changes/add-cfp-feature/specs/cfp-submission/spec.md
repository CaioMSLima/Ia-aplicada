# Spec Delta

## Purpose

Permitir que palestrantes enviem propostas de palestra por um formulário acessível e recebam retorno sobre o envio.

## ADDED Requirements

### Requirement: Formulário de submissão acessível

O formulário MUST iniciar vazio, desabilitar o envio enquanto estiver inválido e associar rótulos e mensagens de erro aos campos correspondentes.

#### Scenario: Formulário recém-aberto
- **WHEN** o palestrante abre o formulário
- **THEN** os campos estão vazios e o botão de envio está desabilitado

#### Scenario: Campo inválido após interação
- **WHEN** o palestrante interage com um campo e deixa seu valor inválido
- **THEN** a mensagem de erro está associada ao campo e o envio permanece desabilitado

### Requirement: Envio de proposta válida

O sistema MUST aceitar uma proposta válida e apresentar confirmação após a resposta de sucesso da API.

#### Scenario: Submissão bem-sucedida
- **WHEN** o palestrante envia uma proposta válida e a API confirma o recebimento
- **THEN** o formulário apresenta uma confirmação de envio

### Requirement: Rejeição de payload inválido

A API MUST devolver HTTP 400 para propostas com campos obrigatórios ausentes, tipos ou valores inválidos ou propriedades fora do contrato.

#### Scenario: Propriedade não permitida
- **WHEN** a API recebe uma proposta com uma propriedade extra
- **THEN** devolve HTTP 400

#### Scenario: Campo obrigatório inválido
- **WHEN** a API recebe uma proposta com um campo obrigatório ausente ou inválido
- **THEN** devolve HTTP 400
