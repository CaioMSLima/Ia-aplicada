# Proposal

## Why

O CFP precisa de um fluxo para receber propostas de palestras. O formulário deve orientar o preenchimento e a API deve aplicar as mesmas regras ao receber dados diretamente.

## What Changes

- Adicionar um formulário acessível de submissão no frontend Angular 22.
- Adicionar à API NestJS uma operação de submissão que devolva HTTP 400 para payloads inválidos.
- Introduzir a biblioteca `shared-types` e exportar `SpeakerDTO` para os dois apps.
- Planejar cobertura Jest para a validação da API e para o estado inicial e o bloqueio do envio no frontend.

## Capabilities

### New Capabilities

- `cfp-submission` — preenchimento, validação e envio de propostas de palestra.

### Modified Capabilities

## Impact

A mudança abrange `frontend/`, `api/`, a nova biblioteca Nx e a configuração de suas dependências e testes.
