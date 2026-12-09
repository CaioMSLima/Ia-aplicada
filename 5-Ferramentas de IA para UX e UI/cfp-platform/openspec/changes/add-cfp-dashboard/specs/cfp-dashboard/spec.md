# Spec Delta

## Purpose

Permitir a consulta local das propostas de palestra aceitas pela API durante a sessão atual.

## ADDED Requirements

### Requirement: Consulta das propostas recebidas

`GET /api/cfp/submissions` MUST retornar HTTP 200 com um array de propostas válidas recebidas na execução atual da API, em ordem de recebimento e no formato de `SpeakerDTO`.

#### Scenario: Sessão sem propostas
- **WHEN** a API ainda não aceitou propostas desde que iniciou
- **THEN** a consulta retorna um array vazio

#### Scenario: Propostas válidas e inválidas
- **WHEN** a API aceita uma proposta válida e rejeita outra com HTTP 400
- **THEN** somente a proposta aceita aparece na consulta

### Requirement: Visualização das palestras

A rota `/dashboard` MUST listar título, nome do palestrante e resumo em HTML semântico e usar a mesma identidade visual do formulário.

#### Scenario: Propostas disponíveis
- **WHEN** o dashboard recebe propostas da API
- **THEN** exibe um item por proposta, com título, nome e resumo

#### Scenario: Carregamento e lista vazia
- **WHEN** o dashboard está buscando propostas ou recebe um array vazio
- **THEN** informa o estado correspondente com feedback acessível

#### Scenario: Falha da consulta
- **WHEN** a consulta falha
- **THEN** o dashboard exibe uma mensagem acessível distinta do estado vazio

### Requirement: Navegação a partir do formulário

O formulário MUST oferecer um link para `/dashboard`, com aparência compatível com suas ações e foco visível por teclado.

#### Scenario: Abertura pelo teclado
- **WHEN** a pessoa foca o link e pressiona Enter
- **THEN** a aplicação abre o dashboard sem enviar o formulário
