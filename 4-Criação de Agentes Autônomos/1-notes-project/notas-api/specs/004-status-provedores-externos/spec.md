# Especificação 004 — Status de provedores externos

Status: implementada após /speckit.implement em 2026-10-24; revisão humana final pendente. Timeout de 6 segundos por tentativa e máximo de três tentativas confirmados pelo usuário. A política do plano foi adotada: timeout/rede/5xx repetíveis, outros HTTP e resposta inválida não repetíveis.

Referência: [constituição](../constitution.md).

## 1. Contexto/problema

Durante o diagnóstico de uma indisponibilidade, o operador precisa consultar o status público de dependências externas para investigar se há um problema conhecido no provedor. Atualmente, as tools operacionais consultam o estado local, mas não oferecem essa observação externa.

A nova tool check_provider_status consulta a página pública de status de GitHub ou Cloudflare, sem chave de API, e retorna uma observação curta. Falha de consulta também é uma observação válida: deve ser apresentada como indisponibilidade da informação, sem derrubar a execução das tools nem afirmar que o provedor está fora do ar.

Um status agregado não comprova a causa de um incidente local e uma página operacional não descarta problemas específicos do usuário. A tool deve reportar o que o provedor publica, sem atribuir causalidade ou alterar incidentes.

## 2. User Stories

- Como operador, quero consultar o status público de GitHub ou Cloudflare quando suspeitar de uma falha externa, para distinguir uma hipótese sobre o provedor de um problema local.
- Como agente consumidor de tools, quero receber indicador e descrição em uma única linha, para usar a observação sem carregar a resposta completa da API no contexto.
- Como operador, quero uma mensagem legível quando a consulta falhar, para continuar o diagnóstico sabendo que o status não pôde ser confirmado.
- Como desenvolvedor, quero testar sucesso e falhas usando fetch injetável, para validar o comportamento sem depender de internet nem do estado real dos provedores.

## 3. Requisitos funcionais

- **RF-1:** Disponibilizar a tool check_provider_status no registro existente, com parâmetro provider opcional, enum github/cloudflare e valor padrão github. O campo deve possuir .describe() explicando os valores e o padrão. Entrada inválida deve produzir resultado textual de erro e não iniciar chamada de rede.
- **RF-2:** A descrição da tool deve indicar quando usá-la: suspeita de dependência externa indisponível, investigação de "é nosso ou do provedor?" e necessidade de consultar o status público antes de concluir que o problema é local. Explicar que se trata de consulta agregada, somente leitura, e não diagnóstico causal.
- **RF-3:** Consultar exclusivamente o endpoint público correspondente ao enum, por HTTPS e sem credenciais: github → https://www.githubstatus.com/api/v2/status.json; cloudflare → https://www.cloudflarestatus.com/api/v2/status.json. Não aceitar URL arbitrária como entrada.
- **RF-4:** Aplicar timeout de 6 segundos por tentativa via AbortSignal.timeout, conforme confirmação do usuário em 2026-10-24. O prazo deve abranger obtenção/leitura da resposta; cada tentativa deve ter seu próprio prazo, sem reaproveitar um sinal já abortado.
- **RF-5:** Em falha de rede, timeout ou HTTP 5xx, permitir até duas novas tentativas, no máximo três chamadas por execução (uma inicial e duas repetições), conforme limite confirmado pelo usuário em 2026-10-24. Timeout é tratado como falha transitória no desenho implementado. Sucesso ou erro não repetível encerra a consulta antes desse limite; uma terceira falha transitória encerra com erro textual, sem quarta tentativa.
- **RF-6:** Não repetir HTTP 4xx, outros status HTTP sem sucesso ou resposta JSON inválida/incompatível. Se uma primeira falha transitória for seguida por erro não repetível, encerrar com a observação desse erro. Esta delimitação foi adotada na implementação autorizada pelo usuário.
- **RF-7:** Validar a resposta externa com Zod, exigindo objeto status contendo indicator e description como strings não vazias. Aceitar e desconsiderar dados adicionais da API, como page; não assumir que respostas HTTP bem-sucedidas são válidas sem essa verificação.
- **RF-8:** Em sucesso, retornar somente uma string de uma linha com provedor, indicador e descrição, por exemplo: github está none - All Systems Operational. Reduzir espaços e quebras de linha recebidos para manter saída em uma linha; não incluir JSON completo, componentes, incidentes externos ou metadados da página. O exemplo é ilustrativo e não afirma o estado atual do provedor.
- **RF-9:** Qualquer falha final deve retornar uma string de erro de uma linha, legível e identificando o provedor quando válido e a categoria do problema: entrada inválida, timeout, rede, HTTP ou resposta inválida. O resultado não deve expor stack trace, segredos, HTML ou corpo bruto do servidor.
- **RF-10:** Nenhuma exceção ou rejeição deve escapar da execução da tool: validação de entrada/resposta, erro de fetch, leitura de corpo e outras falhas devem ser convertidas em resultado textual. Erro é observação; não deve ser convertido em sucesso operacional nem em declaração de que o provedor caiu.
- **RF-11:** A função fetch deve ser injetável. Testes automatizados devem executar sem rede real, usando fake fetch para controlar respostas, falhas e tentativas. Os testes devem cobrir sucesso, timeout e resposta inválida, além dos limites de repetição e do provedor padrão.
- **RF-12:** Preservar os contratos das tools e operações existentes. A consulta não deve criar/resolver incidentes, alterar serviços/alertas/runbooks nem exigir novas tabelas, segredos ou chaves de API.

### Restrições técnicas fornecidas pelo usuário

O registro solicitado é src/agents/tools.ts. Devem ser usados AbortSignal.timeout(6000), schemas Zod, provider como enum com default e descrição, fetch injetável e resultado textual compacto. Estes são requisitos explícitos do pedido, não uma antecipação de um plano técnico adicional.

A execução envolve rede e poderá ser assíncrona. O planejamento deve tratar sua integração com o registro existente sem quebrar ferramentas síncronas. Não se presume que o interpretador local de frases do chat escolherá essa nova tool automaticamente.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1, RF-3):** Quando provider for omitido, a tool deve consultar somente o endpoint público do GitHub e retornar seu resultado sem exigir chave.
- **CA-2 (RF-1, RF-3):** Quando provider for cloudflare, a tool deve consultar somente https://www.cloudflarestatus.com/api/v2/status.json; quando for github, deve usar o endpoint correspondente de GitHub.
- **CA-3 (RF-1, RF-10):** Quando provider tiver valor fora do enum, tipo inválido ou a entrada for incompatível, a tool deve retornar string legível de erro sem chamada de rede e sem lançar exceção/rejeição.
- **CA-4 (RF-2):** Quando a descrição e o schema da tool forem inspecionados, devem explicar os cenários de suspeita de falha externa, os dois provedores, o padrão github e os limites da observação agregada.
- **CA-5 (RF-7, RF-8):** Quando a API retornar HTTP de sucesso e status válido com indicator/description, a tool deve retornar uma única linha com esses valores e o provedor, sem page ou outros dados extras.
- **CA-6 (RF-4, RF-5, RF-9):** Quando uma tentativa ultrapassar 6 segundos, a operação deve ser abortada e seguir a política de repetição confirmada; se o timeout for final, o resultado deve informar timeout sem afirmar indisponibilidade do provedor.
- **CA-7 (RF-5):** Quando a primeira tentativa falhar por rede ou HTTP 5xx e a segunda retornar status válido, a tool deve retornar o resultado da segunda tentativa após exatamente duas chamadas.
- **CA-8 (RF-5, RF-9, RF-10):** Quando as três tentativas falharem por causas transitórias, a tool deve retornar erro textual após a terceira e não realizar uma quarta chamada. Quando as duas primeiras falharem e a terceira retornar status válido, deve retornar esse resultado após exatamente três chamadas.
- **CA-9 (RF-6):** Quando a resposta for HTTP 4xx ou outro HTTP sem sucesso fora de 5xx, a tool deve retornar erro textual sem repetir a chamada, inclusive para HTTP 429.
- **CA-10 (RF-6, RF-7, RF-10):** Quando a API retornar JSON malformado, status ausente, indicator/description ausentes, vazios ou com tipos incompatíveis, a tool deve retornar observação de resposta inválida sem repetição e sem exceção externa.
- **CA-11 (RF-8, RF-9):** Quando indicador, descrição ou erro contiverem quebras de linha, a tool deve manter o resultado final em uma única linha e omitir conteúdo bruto não necessário.
- **CA-12 (RF-10):** Quando fetch ou leitura do corpo rejeitarem ou ocorrer falha inesperada na execução, a tool deve retornar string legível e permitir que o consumidor continue o diagnóstico.
- **CA-13 (RF-11):** Quando a suíte da feature executar, os cenários devem usar fetch falso, comprovar os destinos, valores padrão, sinais de timeout e contagem de chamadas, sem acesso à rede real e sem esperar seis segundos reais para simular timeout.
- **CA-14 (RF-12):** Quando a nova tool for consultada com sucesso ou erro, os dados operacionais locais devem permanecer inalterados e os testes/typecheck das ferramentas existentes devem continuar passando.

## 5. Fora de escopo

- Plano técnico, definição de tarefas e implementação antes da revisão desta especificação.
- API administrativa autenticada de Statuspage, tokens ou chave de qualquer provedor.
- Provedores adicionais, URLs personalizadas ou scraping de HTML.
- Consulta detalhada de componentes/incidentes externos, monitoramento contínuo, alertas agendados, cache ou persistência do status consultado.
- Remediação, criação/resolução automática de incidentes ou alteração dos dados locais.
- Integração com modelo de IA, memória conversacional ou novas frases/rotas de chat para selecionar a tool automaticamente. Se desejadas, precisam ser explicitadas no planejamento como ampliação de escopo.

## 6. Questões em aberto e decisões para revisão

- **Q-1 — Prazo e limite confirmados:** seis segundos por tentativa e máximo de três tentativas no total em 2026-10-24; até aproximadamente 18 segundos mais overhead. O limite de três substitui a proposta inicial de duas. Timeout repetível foi adotado pelo plano implementado, sem atribuir uma confirmação verbal adicional ao usuário.
- **Q-2 — Política adotada:** HTTP 4xx/3xx e JSON/schema inválido não são repetidos; timeout/rede/5xx permitem repetição até o limite. Decisão consolidada ao executar o plano autorizado; revisão humana final permanece pendente.
- **Correções de digitação consolidadas:** cloudflatestatus.com → cloudflarestatus.com; status.josn → status.json; campos externos status.indicator e status.description. Os endpoints públicos corrigidos foram consultados para conferir o contrato, sem fixar seus estados momentâneos na especificação.

### Fontes verificadas em 2026-10-24

- [GitHub Status — API pública](https://www.githubstatus.com/api), endpoint [status.json](https://www.githubstatus.com/api/v2/status.json).
- [Cloudflare Status — API pública](https://www.cloudflarestatus.com/api), endpoint [status.json](https://www.cloudflarestatus.com/api/v2/status.json).
- Context7 retornou a documentação da API administrativa Statuspage, que exige chave e não é a API pública pretendida. Por isso o contrato público foi confirmado na documentação oficial dos próprios provedores.
