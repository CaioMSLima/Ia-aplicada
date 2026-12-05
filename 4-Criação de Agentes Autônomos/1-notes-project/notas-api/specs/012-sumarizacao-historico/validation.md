# Evidências — Sumarização incremental do histórico

Data: 2026-10-30. Implementação técnica concluída; revisões humanas pendentes.

## Ambiente e comandos

Windows x64. Node padrão inicial: 24.16.0. A validação final usou Node 22.20.0 portátil, baixado da distribuição oficial e verificado contra SHA256 oficial. Nenhuma chave real, arquivo .env ou chamada paga ao modelo foi utilizada.

| Verificação | Resultado observado |
| --- | --- |
| Baseline antes da implementação: npm run typecheck / npm test | Passaram; 205 testes no ambiente inicial |
| Typecheck após integração em Node 22 | Passou |
| Suíte completa npm test em Node 22 | 235 testes; 235 passaram, zero falhas/cancelados/skips |
| Testes direcionados de sumarizador, coordenador, Store, transporte e HTTP | Passaram com fake, SQLite :memory: e arquivo temporário |
| Ajuste final da reserva de escape JSON / blocos Unicode | 5 testes direcionados do sumarizador passaram após o ajuste |
| Exemplo offline da feature 012 | 10 turnos; uma atualização na nona requisição; evento único e cache reutilizado |
| Exemplo offline da feature 008 | Passou sem alteração de contrato de ferramentas |
| Typecheck final após exemplo/ajuste | Passou |
| git diff --check em arquivos rastreados alterados da feature | Sem erro de whitespace nesses arquivos |

O diff global aponta uma linha em branco no final do exemplo da feature 002, com alterações anteriores/externas à feature 012. Esse trabalho foi preservado. Arquivos novos/documentos também foram lidos e conferidos na conclusão.

Na primeira regressão, cinco testes antigos ainda esperavam janela 12/métricas antigas. Foram atualizados para o contrato de janela 8 e manutenção separada, sem remover cobertura. Os testes novos identificaram uma fixture de usage ausente que acidentalmente usava o default do helper e um caso de timeout que reutilizava cooldown de tentativa anterior; ambos foram corrigidos. A checagem de prazo de cada consumidor antes do commit também foi acrescentada.

## Critérios de aceite

| Aceite | Evidência |
| --- | --- |
| CA-1/2 | Testes 8/14/16/22/24, contagem por linhas, seq intercaladas, cache sem escrita, primeira atualização normal na nona requisição |
| CA-3 | Prompt com decisões/fatos/incidentes/pendências, JSON validado, limite 600 caracteres, segredos sintéticos omitidos, Unicode e até quatro blocos |
| CA-4 | DDL aditivo, rollback, reabertura, PK/FK/associação da cobertura, estado preservado |
| CA-5 | Coalescência no processo inclusive duas conexões, CAS, resultado obsoleto, inserção durante await e snapshot incompleto |
| CA-6 | HTTP/modelo fake verifica ordem do contexto e mensagem atual única; historyMessages=8 e fonte summary |
| CA-7 | Ordem mutante no resumo não autoriza incidente; refletor só recebe mensagem atual original |
| CA-8 | Evento pós-commit único, callback mesmo após falha posterior, trace do proprietário e usage separado/null |
| CA-9 | Cancelamento individual/todos, timeout, cooldown com relógio fake, fechamento durante trabalho e resultado tardio sem escrita |
| CA-10 | Local sem rede, configuração/injeção/desativação/cache, typecheck, regressão e guia |

Arquivos principais de teste: [Store](../../src/store/conversation-summary.test.ts), [sumarizador](../../src/service/history-summarizer.test.ts), [coordenador](../../src/service/summary-coordinator.test.ts), [chat/HTTP](../../src/service/summary-chat.test.ts), [transporte](../../src/llm/summary-transport.test.ts), [métricas CLI](../../src/chat-metrics.test.ts).

## Decisões finais e limites

- Último prompt do usuário pediu máximo 150: teto operacional reduzido de 180 para **150 estimados por chars/4**, ou 600 unidades UTF-16. Não há tokenizer exato novo.
- O transporte mantém objeto JSON com campo summary; somente o texto em tópicos desse campo é persistido/injetado.
- Pré-verificação reserva o pior caso de escape JSON para o resumo intermediário; partes preservam caracteres Unicode.
- close da composição permanece síncrono por compatibilidade: invalida/cancela trabalhos antes de fechar as Stores. Continuação tardia verifica sinal/estado antes de I/O; o CLI também aguarda drain das esperas canceláveis. Computação externa/nativa que ignore abort pode continuar sem produzir efeitos.
- Messages não é apagada; até sete mensagens antigas podem aguardar lote fora do prompt.
- Resumo pode perder detalhe. Testes com fake comprovam mecanismo, não qualidade semântica do modelo real.
- Modelo configurado deve suportar structured outputs; falha usa fallback/cooldown. Não foi testado provedor real nesta fase.
- Coalescência não evita cobrança duplicada entre processos. Evento não tem outbox durável. userId continua sem autenticação/propriedade de conversa.
- Nenhuma revisão humana foi marcada automaticamente.
