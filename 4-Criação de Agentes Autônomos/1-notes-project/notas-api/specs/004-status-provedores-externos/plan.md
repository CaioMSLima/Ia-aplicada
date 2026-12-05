# Plano técnico — Status de provedores externos

Origem: [spec](./spec.md). Referência: [constituição](../constitution.md).

Status: plano implementado após /speckit.implement em 2026-10-24; revisão humana final pendente. Prazo de seis segundos por tentativa e limite de três tentativas confirmados; timeout/rede/5xx repetíveis e demais HTTP/resposta inválida não repetíveis foram adotados no desenho implementado.

## 1. Arquitetura e arquivos

Fluxo: CLI/registro de tools → ProviderStatusService → cliente HTTP injetável. Domínio contém schemas e tipos puros. Nenhum acesso HTTP no domínio ou na OpsStore; SQLite não participa da consulta externa.

| Arquivo relativo à raiz | Alteração planejada |
| --- | --- |
| src/domain/provider-status.ts | Schemas Zod de entrada/saída externa, enum e tipos inferidos. |
| src/service/provider-status-service.ts | Consulta HTTP, limite de tentativas, validação e resultado textual; fetch recebido como dependência. |
| src/agents/tools.ts | Registrar check_provider_status com schema e descrição orientada a uso; permitir dependência opcional do serviço de status sem quebrar createOpsTools(service). |
| src/ops-application.ts | Receber fetch opcional na configuração e compor o serviço de status com a mesma implementação fornecida ao registro. |
| src/ops-cli.ts | Incluir a tool entre comandos válidos e aguardar a execução antes de serializar/fechar aplicação. |
| src/service/provider-status-service.test.ts | Testar política e contratos com fake fetch, sem rede. |
| src/agents/tools.test.ts | Cobrir execução da nova tool, schema e não mutação local. |
| src/integration/ops-application.test.ts | Verificar composição e consumidores assíncronos sem consulta pública. |
| README.md | Documentar comando, saída textual, limites e uso de fetch injetável nos testes. |

Detalhes: [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [tarefas](./tasks.md).

### Dependências e assincronismo

Definir um tipo de fetch compatível com o uso necessário: URL string e RequestInit → Promise<Response>. Usar fetch nativo em produção; injetar uma função fake nos testes. Não adicionar SDK/driver/dependência externa.

ProviderStatusService aceita entrada unknown e expõe consulta que sempre resolve Promise<string>. Sua fronteira pública captura também erros inesperados. A tool executa essa fronteira diretamente: não colocar validação que lance fora dela. O inputSchema continua disponível para introspecção; a garantia de erro como observação vale para execute.

Manter tipos específicos das tools: consultas atuais continuam síncronas; apenas check_provider_status retorna Promise<string>. Não transformar todas as tools ou OpsChat em assíncronas. Consumidores genéricos devem usar await para aceitar retorno síncrono ou Promise.

Na CLI, tornar runOpsCommand assíncrona e aguardar execute dentro do try, antes do finally que fecha a aplicação. O entrypoint deve aguardar esse resultado antes de JSON.stringify. Não serializar Promise como {} nem fechar a aplicação enquanto uma consulta ainda está em andamento. Falha do provedor retorna resultado textual normal e saída 0; parsing do comando/JSON continua usando os erros atuais.

Para testar esse consumidor sem rede, runOpsCommand deve aceitar um segundo argumento opcional de opções de composição (fetch, path/store), repassado a createOpsApplication; chamadas existentes com apenas args continuam válidas. Testes diretos injetam fetch fake e store isolada. Teste do processo CLI pode usar provider inválido para comprovar observação textual sem consulta externa.

Não incluir seleção automática da tool pelo chat ou mudança nas rotas HTTP nesta feature. Benchmark continua chamando somente o mock operacional e não deve ganhar acesso de rede por registrar uma nova tool.

## 2. Modelo de dados e validação

- Entrada: objeto estrito com provider enum github/cloudflare, default github e .describe() no campo explicando opções/padrão. execute() sem argumento equivale a {}. null, número, enum inválido e campos extras viram observação textual sem rede.
- Resposta: objeto Zod com status contendo indicator e description como strings aparadas e não vazias. Usar objetos que aceitem/desconsiderem campos adicionais do provedor, como page, em vez de rejeitar payload oficial por conter metadados.
- Indicator permanece string validada, sem conversão para saúde local ou severidade de incidente. Descrição mantém idioma publicado pelo provedor.
- Resultado público: string compacta de uma linha, normalizando espaços/quebras e sem JSON bruto ou dados adicionais. Templates de erro estáveis não interpolam stack, body HTML ou mensagem arbitrária de exceção.

Sem novas entidades persistidas, tabelas ou migrações. Ver [modelo de dados](./data-model.md).

## 3. Contratos e fluxo de consulta

### Configuração fixa

| provider | Endpoint HTTPS |
| --- | --- |
| github | https://www.githubstatus.com/api/v2/status.json |
| cloudflare | https://www.cloudflarestatus.com/api/v2/status.json |

Usar GET, Accept application/json e User-Agent identificável da aplicação, sem inventar contato pessoal ou enviar credenciais. Resolver URL somente pelo enum. Propor redirecionamento manual: 3xx vira erro HTTP não repetível, sem seguir URLs externas arbitrárias.

### Algoritmo proposto

1. Entrar na fronteira protegida e validar entrada. Em falha, resolver string de entrada inválida sem fetch.
2. Para no máximo três tentativas, criar novo AbortSignal.timeout(6000) e chamar fetch com esse sinal. Não compartilhar sinal entre tentativas.
3. Em status HTTP sem sucesso, ignorar o corpo como dado de status. HTTP 5xx permite próxima tentativa; 3xx/4xx e demais status não exitosos encerram com observação HTTP. Liberar/cancelar corpo não consumido quando possível, sem permitir que falha de limpeza escape ou bloqueie uma repetição.
4. Em HTTP bem-sucedido, ler JSON ainda sob o mesmo sinal. Rejeição de rede/leitura de transporte é transitória; JSON malformado (SyntaxError) e incompatibilidade Zod são não repetíveis. Timeout na leitura do corpo também usa a política de timeout.
5. Validar payload e formatar uma linha de sucesso. Ao obter resultado válido, encerrar imediatamente.
6. Capturar timeout/rede; repetir somente se ainda houver tentativa disponível. Não acrescentar backoff, novas tentativas ocultas ou espera adicional não solicitada. Na terceira falha, resolver a observação final.
7. Captura externa converte falhas inesperadas restantes em erro textual genérico; nenhuma rejeição deve sair de execute.

Proposta de classificação: timeout pelo estado/reason do sinal ou nome TimeoutError; falha de transporte distinguida de SyntaxError de JSON e schema inválido. Não chamar toda falha de resposta de "rede" e repetir indevidamente.

Três tentativas de 6 segundos significam aproximadamente 18 segundos de espera potencial mais overhead. Não prometer limite rígido de tempo de CPU. O fetch falso deve cumprir o contrato de cancelamento; um fake que ignore o sinal indefinidamente não representa o fetch nativo.

### Resultados

Sucesso ilustrativo: github está none - All Systems Operational.

Erros ilustrativos: github: não foi possível consultar o status (timeout após 3 tentativas); cloudflare: não foi possível consultar o status (HTTP 404); status do provedor: entrada inválida; github: resposta inválida do provedor.

A saída informa falta de observação, não indisponibilidade comprovada. Ver [contrato](./contracts/README.md).

## 4. Decisões, trade-offs e revisão

| Tema | Decisão/proposta e consequência |
| --- | --- |
| Timeout e limite | Confirmados: 6000 ms por tentativa, máximo três chamadas. |
| Política transitória | Proposta: timeout, rede e 5xx repetíveis; 4xx/3xx e JSON/schema inválido não repetíveis. Pendência já registrada na spec. |
| Serviço separado | Isola I/O e resiliência, evita acoplar HTTP externo à store e ao domínio. |
| Fetch nativo injetável | Sem biblioteca adicional; testes controlam comportamento e destino. |
| Registro misto | Preserva as tools existentes; consumidores genéricos precisam aguardar a execução. |
| Erro como observação | Permite continuar diagnóstico; CLI imprime string de erro com saída 0 quando a tool foi executada normalmente. |
| Estado agregado | Não é diagnóstico de causa; nenhum dado local será atualizado. |
| Payload com extras | Aceita API pública real e descarta metadados do contexto. |
| Sem rede em testes | Resultados reproduzíveis; integração com endpoint real não é requisito de teste automatizado. |

Revisar a política proposta junto do plano antes da implementação. O pedido de tarefas autoriza criar o artefato seguinte, sem representar aprovação automática de detalhes não discutidos ou revisão final.

## 5. Estratégia de testes node:test

| Grupo | Cenários/aceite |
| --- | --- |
| Entrada | Omissão → github; github/cloudflare corretos; enum/tipo/campo extra inválido → texto e zero fetch (CA-1 a CA-4). |
| Sucesso | HTTP válido, page extra descartado, descrição/indicador não vazios, uma linha, nenhuma tentativa adicional (CA-5, CA-11). |
| Repetição | Rede/5xx/timeout → sucesso na segunda e terceira; três falhas → três chamadas e erro textual; transitório seguido de 4xx/schema inválido encerra cedo (CA-6 a CA-9). |
| Resposta | JSON malformado, campos ausentes/tipos errados/vazios, falha ao ler corpo, descrição multilinha, sem HTML/stack na saída (CA-10 a CA-12). |
| Tempo | Espionar/injetar controladamente a fábrica AbortSignal.timeout no teste com restauração automática; conferir argumento 6000 e sinais distintos; fake fetch observa abort e rejeita imediatamente. Não aguardar 6/18 segundos reais. |
| Integração | createOpsApplication recebe fetch fake e a tool usa essa função; CLI aguarda Promise antes de fechar/serializar; consultas não alteram SQLite :memory:; benchmark e chat atuais sem rede (CA-13, CA-14). |
| Regressão | npm test, npm run typecheck e checagem de exemplos existentes. |

Não presumir que mock.timers de setTimeout intercepta os mecanismos internos de AbortSignal.timeout. Preferir mock específico da fábrica com t.mock.method e fake que respeite seu sinal. Cobrir timeout antes dos headers e durante leitura do corpo. Usar Response real com JSON para testes comuns e um fake controlado apenas onde for necessário simular leitura interrompida.

Evidências da implementação: 110 testes e npm run typecheck passaram no Node.js 24.16.0. O exemplo 004 foi executado e checado isoladamente sem rede. A checagem conjunta de exemplos encontra erro no arquivo de referência da feature 002; pendência registrada nas [tarefas](./tasks.md), sem alterar aquele conteúdo nesta feature.
