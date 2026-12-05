# Evidências 018 — War Room web

Implementação autorizada por /speckit.implement em 2026-11-05. Validação concluída durante a execução da sessão (relógio do terminal já em 2026-11-06 UTC). Revisão humana formal permanece aberta.

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [execução](../../web/README.md).

## Resultado entregue

- React + TypeScript + Vite em web/, base /opspilot/ e configuração sem leitura de arquivos de ambiente.
- POST /chat com approvalMode required, gate antes de abrir/resolver incidente e 202 com cartão de decisão.
- Decisão e efeito local atômicos em SQLite; token transitório, expiração, repetição idempotente, conflito e reconciliação por GET.
- Traces tipados inline/persistidos, ocultação preservada, configurações, isolamento por API, temas e layout responsivo.
- Snapshots v2 aditivos para required, sem reconstruir tabelas v1; status agrega os dois conjuntos. Legado sem required preservado.
- CORS com origens configuráveis, suporte a mesma origem, preflight sem efeitos, cabeçalhos para erros e exposição de X-Request-id.

## Ambiente e versões

- Runtime inicial do terminal: Node 24.16.0, npm 12.0.2.
- Validação final de backend e de tipos/build/testes puros do frontend: Node 22.20.0, binário temporário node-win-x64, conforme família do projeto.
- Vite 8.3.6, React/React DOM 19.3.1, Zod 4.6.7, TypeScript 7.0.2, tsx 4.23.15, plugin React 6.2.1.
- Harness Playwright 1.65.0/Chromium 158.0.8127.18 executado pelo npm do terminal (Node 24); aplicação também compilada com sucesso no Node 22.
- Dependências web fixadas no package.json e lockfile próprios; npm audit reportou zero vulnerabilidades no conjunto instalado. Sem instalação ou alteração de dependências da raiz neste turno.

## Verificações executadas

| Verificação | Resultado |
| --- | --- |
| Backend typecheck | Passou |
| Suíte completa backend, Node 22.20.0, concorrência 2 | 437 testes passaram, zero falhas/cancelamentos/skips/todo; aproximadamente 120,5 s |
| Testes puros frontend, Node 22.20.0 | 6 passaram, zero falhas |
| Frontend typecheck, Node 22.20.0 | Passou |
| Build Vite, Node 22.20.0 | Passou, 119 módulos; JS ~334,8 kB / gzip ~101,6 kB, CSS ~11 kB |
| Navegador | 5 testes passaram, zero falhas; aproximadamente 23,6 s |
| git diff --check | Passou; avisos locais LF/CRLF não são erros de whitespace |
| Inspeção visual | Capturas desktop claro/escuro e 320 px revisadas; sem corte horizontal |

Comando da suíte: node --import tsx --test --test-concurrency=2 --test-reporter=tap "src/**/*.test.ts", usando explicitamente o executável Node 22. O npm test da raiz aponta para o mesmo conjunto; concorrência 2 foi usada para evitar sobrecarregar os workers/importações. O arquivo TAP completo ficou temporário fora do repositório.

## Provas dos gates

- **G-1:** testes local e react/planExecute/reflect confirmam 202 com zero escrita anterior à decisão; não há observation success fictícia. Guardrails da mensagem atual permanecem anteriores ao gate; testes existentes de autorização e estratégias seguem verdes.
- **G-2:** teste HTTP gera snapshot v2/status 202 e snapshot legado v1 na mesma instância, consulta por ID e agrega sem erros; regressões da 016/017, DDL, reabertura, uso e índices continuam passando.
- **G-3:** trigger SQL força falha após alteração de incidents e antes da gravação final: rollback restaura incidente e proposta pending. Reabertura preserva decisão comprometida. Dois processos, duas conexões e a mesma capability retornam o mesmo resultado e apenas um incidente.
- Constraints SQL são testadas diretamente para severidade, decisão e estado de execução; transformação de oneOf em anyOf foi necessária para o gerador de CHECKs da nova tabela.

## Navegador e acessibilidade

Harness usa servidores de teste: preview 4173, API real em memória 4319 e dev 5173. Modelos externos e o banco de trabalho não são usados.

Cenários: build sob /opspilot/, reload/URL persistida, continuidade de conversationId, trace, aprovação, tema, foco; URL inválida e Escape; API real com CORS, negar e aprovar; perda da resposta de decisão com exatamente um POST e reconciliação por GET; base pública no desenvolvimento. Evidência final de execução atualizada no checklist.

Foco é devolvido à engrenagem no fechamento do diálogo e ao título do cartão após uma decisão que remove os botões. Teste de viewport de 320 CSS px verifica ausência de rolagem horizontal. A UI oferece status acessível, labels e redução de movimento. Texto normal, secundário e botões nos temas claro/escuro tiveram contraste calculado; texto secundário sobre superfície: ~6,08:1 claro e ~7,76:1 escuro. Bordas interativas usam token próprio para atingir pelo menos 3:1 sem engrossar divisórias estruturais.

Não houve auditoria com leitor de tela real nem certificação WCAG; inspeção visual e testes de semântica/foco não substituem essa revisão. Zoom 200% não foi medido com configuração real de zoom do navegador; reflow a 320 px foi conferido.

## Ajustes durante a implementação

- Gate usa AsyncLocalStorage com contexto isolado por runChat e intercepção nas ferramentas existentes. Evita modificar a topologia do grafo, preservando suspensão antes do efeito e a autorização atual.
- Trace/métricas são capturados por observador por execução, cobrindo estratégias com ChatExecution próprio; a suspensão não vira erro genérico de ferramenta.
- ApprovalStore é implementada pelo SqliteOpsStore na mesma conexão. Criação das tabelas de aprovação é habilitada na composição HTTP; uso legado direto do Store continua compatível com seus testes de quatro tabelas.
- Schemas Zod de browser são independentes; teste de contrato usa resposta 202 real do servidor e o parser de trace da UI.
- Harness de navegador usa o runner nativo Playwright por seus fixtures/webServer, em vez do wrapper node:test sugerido no plano. Domínio, serviços, rede/reducer e restante do backend usam node:test.
- Diretório de tabelas e gerador SQL v1 continuam intactos; v2 recebe validação adicional do próprio DDL.
- URL inicial é mesma origem; no desenvolvimento com Vite e API em portas diferentes, o operador configura a API explicitamente.

## Falhas encontradas e corrigidas

- Primeiro teste de reabertura falhou no cleanup Windows porque o banco ainda estava aberto; ordem de fechamento corrigida.
- Tipagem de união em closures foi corrigida sem casts para apagar erros.
- Fetch do browser precisava ser chamado com contexto global; o teste de navegador detectou Illegal invocation mascarado como falha de rede, corrigido com wrapper do Fetch.
- Um CHECK de severidade não cobria oneOf gerado pelo Zod; teste SQL direto detectou a lacuna e a normalização de união corrigiu a constraint.
- Todas essas falhas precedem a execução final verde descrita acima.

## Limites preservados

Sem deploy, commit ou limpeza de alterações anteriores. Clientes sem required continuam com a política legada; não há login novo. A garantia de execução única é por proposta e efeito local na mesma transação. Recarregar perde a capability da tela; propostas sem decisão expiram sem execução. Origens reais de produção devem ser configuradas explicitamente. Históricos/snapshots e criação da proposta não usam transação distribuída; eventual proposta órfã sem token entregue não executa ação.

## Correção de diagnóstico — 2026-11-06

Capturas do usuário mostraram a origem Vite 5173 configurada como API e 404 em /chat. O cliente agora preserva status HTTP ao receber HTML/JSON inválido, orienta corrigir a URL na engrenagem e diferencia falha HTTP de resposta de sucesso malformada. Erros JSON de domínio continuam preservados. Ajuda de configurações distingue frontend 5173 e API padrão 3000. Sete testes puros do frontend passaram, incluindo regressão para HTML 404/502 e JSON 200 inválido; typecheck/build passaram. API local /status respondeu 200 na porta 3000. A preferência de mesma origem foi preservada para instalações onde UI e API compartilham origem.

Verificação adicional do serviço em execução: OPTIONS /chat com Origin http://127.0.0.1:5173 retornou 403 CORS_ORIGIN_DENIED. Além de corrigir a URL na interface, o processo da API precisa ser reiniciado com essa origem em OPSPILOT_CORS_ORIGINS. O processo existente não foi encerrado nem sua configuração substituída automaticamente.

## Orientação de autorização — 2026-11-06

Resposta relatada pelo usuário sugeriu uma confirmação sem gravidade que authorizeMutation rejeita. O prompt agora explica o formato aceito, proíbe escolher sev1 quando a mensagem atual não informa gravidade, evita confirmações vagas e orienta chamar a ferramenta quando já autorizada, deixando a decisão ao cartão do servidor. Adicionada regressão para pedido sem gravidade/confirmo e comando completo com severidade vinculada. Passaram 16 testes direcionados (política e HTTP War Room) e typecheck. Os testes de LLM usam fakes; não se presume garantia sobre a saída de qualquer modelo real. O processo da API precisa reiniciar para carregar o prompt atualizado.

## Gravidades low/medium/high — 2026-11-06

Pedido do usuário implementado: low (baixa), medium (média), high (alta), com mediu normalizado para medium no chat. Os schemas públicos, ferramentas/MCP, agente, autorização, sementes, exemplos e contratos da UI usam somente os três valores novos. Nomes antigos e critical não são aceitos como novas gravidades. High agora representa o nível alto; não mantém o antigo alias que o associava ao nível intermediário.

A Store SQLite preserva o schema v1 e os dados existentes: codec privado high↔sev1, medium↔sev2, low↔sev3 em incidentes, alertas e command/result de aprovações. CHECKs de approvals continuam no formato privado existente. Títulos e mensagens históricos não são reescritos. O usuário precisa reiniciar o processo da API para carregar o contrato novo e recarregar a interface; não foi encerrado o servidor de trabalho automaticamente.

Validação: typecheck backend passou; suíte completa passou com 441 testes, zero falhas/cancelamentos/skips/todo (aprox. 104,9 s). Frontend: sete testes, typecheck/build e cinco testes de navegador passaram (21,8 s). O harness reutilizou o frontend de desenvolvimento já aberto e iniciou sua própria API de teste em memória; não reiniciou nem alterou o banco do servidor de trabalho. Testes adicionais cobrem gravidades estritas, mediu, registros brutos v1, nomes públicos de alertas e propostas pendentes/concluídas após reabertura. Testes SQL diretos usam o codec dos valores armazenados, enquanto os contratos públicos são validados separadamente. A primeira rodada apontou fixtures SQL no vocabulário público; corrigidas para testar explicitamente o formato privado do banco, sem relaxar constraints.


## Pedido natural com gravidade e assunto — 2026-11-06

A frase da captura, “Quero que crie um incidente medio no checkout sobre pagamento”, agora autoriza a proposta para checkout com gravidade medium. A política aceita prefixos diretos, no/na, assunto e espaços repetidos; mantém vínculo ao serviço e gravidade informados e rejeita negação, condição, citação, relato histórico e múltiplas operações/alvos/gravidades. Aliases em português são normalizados somente no chat. O prompt orienta chamar a ferramenta sem exigir outra confirmação textual e permite compor o título com o assunto. O interpretador local legado preserva sua extração de serviço/gravidade, inclusive a frase anterior sobre p99; a War Room continua protegida pelo gate de autorização.

Validação final: 452 testes backend passaram, zero falhas/cancelamentos/skips/todo, aproximadamente 62,8 s; npm run typecheck passou. Os 35 testes direcionados passaram. Quatro regressões HTTP exercitam a frase exata em local/react/planExecute/reflect, verificando 202 pending, zero incidentes antes de aprovar e exatamente um incidente medium do checkout após aprovar. Modelos são simulados, sem chamada ao provedor real. Não houve alteração na interface nesta correção. Na primeira execução, o fechamento de bancos temporários no Windows e a compatibilidade de uma frase local existente falharam; ambos corrigidos antes da execução final verde. Reiniciar o processo da API é necessário para carregar o código/prompt; os servidores do usuário não foram encerrados. Revisões humanas H-1/H-2 permanecem abertas.
