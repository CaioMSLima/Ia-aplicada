# Validação 020 — Modo equipe

Data: 2026-11-08. Implementação local autorizada por /speckit.implements e exemplo de supervisor fornecido pelo usuário. Unidade oito handoffs confirmada explicitamente durante a execução. Revisões humanas formais não marcadas.

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [quickstart](./quickstart.md).

## Resultado implementado

- Rota team explícita via HTTP e CLI; roteamento automático anterior preservado. Não há seletor novo na UI.
- Supervisor com saída next/brief via withStructuredOutput; destinos analista, planejador, executor e done.
- Blackboard efêmero e isolado, com evidências reais, plano, resultados, pendências e contribuições.
- Analista factual com tools de leitura e sem propostas; planejador sem tools; executor com autorização pela mensagem original e aprovação existente.
- Oito handoffs máximos, compartilhando o teto global de dez tentativas LLM e os limites de tools/prazo. Um request pode terminar antes do oitavo.
- Handoff inline e persistido reconhecido no painel. Brief público fixo por papel; instrução privada do supervisor fora do trace/logs.
- DDL histórico congelado e novas tabelas v3 para requests team, sem recriar dados v1/v2. GET/status preservam versões anteriores.

## Ambiente e comandos observados

Node portátil 22.20.0 foi preparado em pasta temporária, pois o Node padrão da máquina é 24.16.0. Nenhuma dependência do projeto ou lockfile foi atualizada. O inicializador do sandbox continuava com helper_unknown_error; comandos de leitura, escrita e teste foram executados pela ferramenta de terminal com elevação revisada, sem alterar o perfil do workspace.

| Verificação | Resultado observado |
| --- | --- |
| npm run typecheck, backend | Passou durante implementação; revisão final também executada |
| npm test, concorrência padrão | Timeouts nos testes antigos de subprocessos do Windows; sem alterar seus prazos |
| npm test -- --test-concurrency=2 | Persistiram timeouts de subprocessos |
| node --import tsx --test --test-concurrency=1 "src/**/*.test.ts" | **477 testes passaram**, zero falhas/cancelados/skips; 203,8 s |
| npm --prefix web run typecheck | Passou |
| npm --prefix web test | **17 testes passaram** |
| npm --prefix web run build | Passou, Vite 8.3.6; base local /opspilot/ preservada |
| Playwright e2e/team.spec.ts | **1 teste passou**; Handoff inline/persistido v3, campos e ocultação visíveis |
| git diff --check | Passou; aviso de normalização LF/CRLF no README não é erro de whitespace |

A execução serial usa os mesmos testes, limites e assertions; somente reduz a concorrência entre arquivos. Nenhum teste foi desativado ou teve timeout aumentado. A falha de concorrência não foi tratada como defeito do modo equipe nem ocultada no registro.

Depois da suíte completa, foi acrescentada a validação explícita de capacidade do adaptador supervisor ausente e refinado o mapeamento pai/filho. Regressão dirigida final e seu resultado são registrados no complemento ao fim deste documento; não alegar que o teste novo fazia parte dos 477 anteriores.

## Evidências dos cenários

| Aceites | Evidência |
| --- | --- |
| CA-1/14 | Contratos de rota, flag CLI, regressão das três rotas anteriores e snapshots históricos |
| CA-2/9 | Testes reais do adaptador estrutural com fetch simulado e rejeição de destino/estrutura; Handoff só antes de despacho aceito |
| CA-3/15 | Compartilhamento de observações entre papéis, requests intercalados sem vazamento e rejeição de autorização por brief |
| CA-4/5 | Analista impedido de escrever/propor mesmo com ordem original de escrita; planejador impede tool_calls |
| CA-6/7/8 | HTTP 202 antes de efeito, aprovação idempotente, negar/expirar não escrevem; contador de mutação/callId entre visitas |
| CA-10 | Normalização web v1/v2/v3 e smoke de navegador com conteúdo ocultado |
| CA-11 | Coordenador aceita oito despachos e impede o nono com modelo-porta roteirizado; nenhum nono Handoff |
| CA-12 | Integração real de TurnModel inclui supervisor no teto dez, cancelamento e fallback medido |
| CA-13 | Falha após Handoff mantém snapshot v3 e não expõe erro privado |
| CA-14 | SQLite histórico em memória, DDL v1/v2 preservado, reabertura, rollback v3 e status com três versões |

O teste de oito/nove usa uma porta de modelo sem envio a provedor para isolar o contador de handoffs. Outro teste usa TurnModel real e confirma interrupção pelo teto global antes de superar dez envios; não foram concedidas chamadas grátis ao código de produção.

## Limites e escopo preservado

Sem modelo externo pago, rede de provedor real, banco operacional, leitura de .env, deploy, commit ou push. A alteração preexistente em specs/002-persistencia-json-cli/example.ts foi preservada e não pertence a esta implementação.

Q-3 de seleção automática não recebeu resposta explícita; a versão implementada mantém o comportamento automático anterior e oferece team por escolha explícita. Um futuro pedido pode ampliar o roteador. As revisões humanas H020-01/H020-02/H020-03 continuam pendentes; o comando de implementação autorizou trabalho técnico sem simular essas revisões.

Os exemplos com typos foram normalizados para withStructuredOutput/invoke/describe e identificador analista; done foi adotado conforme o exemplo novo do usuário. A ausência de Handoff terminal segue o contrato de despacho a especialista; done é conclusão, não nono despacho.


## Regressão final

- Typecheck backend final passou no Node 22.20.0.
- Regressão dirigida de src/team, src/graph, HTTP team e SQLite team: **62 testes passaram**, zero falhas/skips, 18,8 s. Inclui a validação de supervisor ausente sem contabilizar envio inexistente.
- Após acrescentar a asserção de integridade contra IDs duplicados entre famílias: **quatro testes SQLite passaram**, zero falhas/skips; GET e status rejeitam corrupção sem dupla contagem.
- Typecheck backend e git diff --check passaram após os últimos ajustes de código. As suites web/build/smoke anteriores permanecem válidas: não houve alteração posterior no frontend.
