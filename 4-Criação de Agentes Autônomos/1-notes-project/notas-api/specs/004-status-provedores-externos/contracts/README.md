# Contrato — check_provider_status

Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md).

Status: contrato implementado em 2026-10-24; revisão humana final pendente.

## Registro e entrada

Tool check_provider_status em src/agents/tools.ts com description, inputSchema e execute. Entrada: {provider?: "github"|"cloudflare"}; default github. execute() deve aceitar omissão como {} e retornar Promise<string>.

Descrição: usar quando houver suspeita de falha de dependência externa ou dúvida entre problema local/provedor. Informar que consulta apenas o status público agregado, sem diagnosticar causa, remediar ou alterar dados. O campo provider terá .describe() com as duas opções e o valor padrão.

## Consulta pública

| provider | GET |
| --- | --- |
| github | https://www.githubstatus.com/api/v2/status.json |
| cloudflare | https://www.cloudflarestatus.com/api/v2/status.json |

Sem chave ou Authorization. URL fixa por enum. Sinal AbortSignal.timeout(6000) novo por tentativa; até três tentativas totais. Repetir timeout/rede/5xx; encerrar para outros HTTP, JSON inválido ou schema incompatível. Não seguir redirecionamentos automaticamente.

## Retorno

A referência enviada foi incorporada mantendo o contrato real da API: status.indicator (não indicador) e host cloudflarestatus.com. A função fetchProviderStatus(provider, doFetch) é exportada pelo serviço para uso direto com fetch injetável. A política já confirmada prevalece sobre os valores ilustrativos do trecho: três tentativas de 6000 ms, não duas de 10000 ms.

Em falha final, a observação orienta continuar o diagnóstico pelos alertas disponíveis e informar ao plantonista a limitação. Isso é texto retornado: a tool não consulta alertas automaticamente nem envia notificações. Não interpolar mensagens internas de exceção; nenhum caminho retorna undefined.

Sucesso ilustrativo: github está none - All Systems Operational.

Falhas ilustrativas: github: não foi possível consultar o status (timeout após 3 tentativas); cloudflare: não foi possível consultar o status (HTTP 404); github: resposta inválida do provedor; status do provedor: entrada inválida.

Toda saída é uma string de uma linha, sem resposta bruta, stack ou inferência de indisponibilidade. Erros são resultados normais: execute não pode lançar nem rejeitar, inclusive na validação de entrada ou leitura do corpo.

## Consumidores

createOpsApplication deve aceitar fetch injetável sem quebrar opções atuais; createOpsTools(service) deve continuar válido. Ferramentas existentes mantêm seus tipos/resultados síncronos. A CLI deve aceitar o novo nome, aguardar execute e imprimir uma string JSON, com código 0 para sucesso ou observação de erro da tool. Comando ou JSON de entrada malformado conserva o erro de CLI existente.

Não haverá nova rota HTTP, seleção automática por frase no chat, memória ou integração de IA nesta feature. Usar somente o registro local/CLI ou composição programática.
