# Pesquisa e decisões 018

Status: pesquisa e histórico de decisões, 2026-11-05; implementação realizada, revisão formal pendente. Ver [evidências](./validation.md).
Referências: [plano](./plan.md), [spec](./spec.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md).

## Fontes novas consultadas

Consultas Context7 precedidas por resolve-library-id; escolhidas fontes oficiais por correspondência e reputação. Skill Context7 lida pelo terminal escalado após falha de inicialização do terminal comum.

| Assunto | ID consultado | Fonte e efeito no plano |
| --- | --- | --- |
| Base pública/build | /vitejs/vite | [Build](https://github.com/vitejs/vite/blob/main/docs/guide/build.md): base reescreve assets; não é prefixo da API |
| Tipos no Vite | /vitejs/vite | [Features](https://github.com/vitejs/vite/blob/main/docs/guide/features.md): transpilar não substitui typecheck |
| Requisitos Node | /vitejs/vite | [Manifest](https://github.com/vitejs/vite/blob/main/packages/vite/package.json): ^20.19 ou >=22.12; manter família Node 22 do projeto |
| Respostas tardias | /reactjs/react.dev | [Effects](https://github.com/reactjs/react.dev/blob/main/src/content/learn/synchronizing-with-effects.md): cleanup deve ignorar resposta obsoleta; geração e abort são complementares |
| SQLite síncrono | /nodejs/node/v22_20_0 | [SQLite Node 22.20](https://github.com/nodejs/node/blob/v22.20.0/doc/api/sqlite.md): DatabaseSync, prepare e parâmetros vinculados |

Fontes main são mutáveis; não significam versões instaladas. Fixar versões e conferir engines/exports/flags de configuração na implementação. A semântica CORS, a interface acessível e o protocolo de capability são decisões de projeto; não atribuir esses detalhes às consultas acima.

## Evidência local consolidada

- [Comando de planejamento](../../.github/prompts/planejar.prompt.md) exige plano e quatro complementos, sem implementar.
- [Constituição](../constitution.md) exige Store, Zod, node:http e testes; [design](../../.github/instructions/designn.instrucions.md) rege hierarquia, temas e acessibilidade.
- [Grafo](../../src/graph/production-GraniteSpeechProcessor.ts) e [estratégia legada](../../src/service/llm-chat-strategy.ts) autorizam mutação antes de registry.execute; [modo local](../../src/service/ops-chat.ts) escreve por tools diretamente. Interceptar somente a resposta HTTP chegaria tarde.
- [Store de operações](../../src/store/sqlite-ops-stores.ts) possui conexão privada e métodos síncronos: a decisão não pode usar outra conexão para a escrita se prometer atomicidade.
- [Store de requests](../../src/store/sqlite-request-store.ts) compara DDL normalizado, e [DDL](../../src/store/request-schema.ts) limita succeeded a status 200. Mudar só a borda para 202 quebra persistência.
- [Startup](../../src/index.ts) ouve em loopback, compõe Stores separados e o [tsconfig](../../tsconfig.json) inclui só src; frontend não deve herdar tipos Node/bibliotecas do backend.
- A pesquisa anterior da spec já distinguia base de UI e API/CORS; aqui essa conclusão foi conferida novamente.

## Decisões e alternativas

| ID | Proposta | Motivo e trade-off |
| --- | --- | --- |
| D-1 | Planejar backend de aprovação junto com web, condicionado à confirmação Q-1 | Entrega integrada; alternativa frontend apenas fica dependente de API ainda inexistente |
| D-2 | approvalMode required opt-in por turno HTTP; omitido mantém legado | Evita quebra de CLI/MCP; não impõe controle global a clientes existentes |
| D-3 | Suspender no primeiro comando mutável autorizado e encerrar turno; executar decisão sem modelo | Não exige retomar grafo/checkpoints e impede sucesso inventado; cartão recebe resultado direto |
| D-4 | Só open_incident/resolve_incident; decisão + efeito na mesma conexão/transação | Prova local de não duplicação; não extensível automaticamente a chamadas externas |
| D-5 | Token capability aleatório, digest no banco e Bearer na decisão/consulta | userId não autentica; reduz autoridade implícita sem novo login. Perda do token não é recuperável nesta versão |
| D-6 | Tabelas v2 aditivas; manter v1 intacta e ler/consultar ambos | Evita reconstrução de DDL estrito e perda de histórico; exige duplicar projeção/índices e testar paridade |
| D-7 | React reducer, Fetch, CSS e HTML nativos; uma página | Poucas dependências; acessibilidade e estados devem ter verificação manual e de navegador |
| D-8 | URL em localStorage, contexto/token em memória, generation por troca | Isolamento de instâncias; sem histórico ou recuperação de proposta após reload |
| D-9 | CORS por lista explícita no servidor e sem cookies | Funciona com API configurável sem abrir todas as origens; operador informa origens do ambiente |

Alternativa rejeitada: exibir cartão depois de executar a ação; impossível cumprir aprovação prévia.
Alternativa rejeitada: repetir comando pelo chat ao clicar Aprovar; pode chamar LLM novamente e duplicar efeitos.
Alternativa rejeitada: guardar resultado em conexão separada da mutação; crash entre commits produz decisão inconsistente.
Alternativa adiada: migrar/reconstruir requests v1; possível com protótipo e testes, mas maior risco do que tabelas aditivas nesta feature.
Alternativa adiada: library de UI/roteador, streaming ou checkpoints persistidos; sem necessidade funcional nesta versão.

## Pendências e provas futuras

- Q-1 e revisão D-1 a D-9; TTL de 15 minutos e origens reais.
- G-1 gate síncrono/assíncrono e captura específica da suspensão sem cair em conversão genérica.
- G-2 união v1/v2, comparador de schema, status e paridade do trace.
- G-3 COMMIT atômico com concorrência, rollback e reabertura.
- Conferir versões de React/Vite/plugin React/TS e ferramenta de navegador no momento de implementar; nenhum pacote instalado.
- Sem example.ts: os contratos propostos não existem ainda; exemplos JSON documentais são suficientes e não alegam APIs locais executáveis.

Histórico preservado: a spec levantou Q-1 sem resposta individual. /speckit.planing autoriza produzir a proposta completa, sem confirmar resposta, revisão formal ou implementação.


## Implementação autorizada e estado atual

Atualização de 2026-11-05: /speckit.implement autorizou executar o desenho de backend integrado e frontend. Os trechos acima preservam o planejamento e seu histórico; o comportamento entregue e os ajustes efetivos estão nas [evidências](./validation.md). Revisões humanas formais não foram marcadas.

A implementação usa gate isolado por AsyncLocalStorage, ApprovalStore transacional na conexão de operações, snapshots v2 aditivos e CORS com exceção para mesma origem. A UI usa React 19.3.1/Vite 8.3.6. O harness de navegador usa o runner nativo Playwright; testes puros e backend usam node:test. A interface está disponível com os comandos do [README web](../../web/README.md).
