# Proposal

## Why

Hoje a API confirma propostas válidas, mas não guarda os dados para consulta. O dashboard permite conferir as palestras recebidas durante uma sessão local.

## What Changes

- Adicionar `GET /api/cfp/submissions` para listar propostas válidas recebidas pelo POST existente.
- Exibir a listagem em `/dashboard` e adicionar ao formulário um link estilizado como botão.
- Reutilizar cores, tipografia, espaçamento e foco do formulário na nova tela.

## Capabilities

### New Capabilities

- `cfp-dashboard`: consulta e visualização das propostas de palestra recebidas.

### Modified Capabilities

## Impact

Afeta o controller e o serviço NestJS, o roteamento e a interface Angular 22 e os testes de integração. Reutiliza `SpeakerDTO`. A verificação ponta a ponta pelo formulário depende da integração HTTP planejada em `add-cfp-feature`.
