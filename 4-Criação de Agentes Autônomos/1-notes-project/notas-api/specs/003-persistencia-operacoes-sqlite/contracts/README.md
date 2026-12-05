# Contratos operacionais

Referências: [spec](../spec.md), [modelo](../data-model.md), [tools](../../../src/agents/tools.ts).

## Tools locais

| Tool | Entrada | Saída |
| --- | --- | --- |
| list_services | {} | Service[] |
| list_alerts | status opcional: firing/resolved/all, default firing | Alert[] |
| list_incidents | status opcional: open/resolved/all, default open | Incident[] |
| consultar_runbook | service: ID do serviço | Runbook ou null |
| open_incident | title, service_id, severity: sev1/sev2/sev3 | Incident com status open |
| resolve_incident | id, summary opcional ou null | Incident resolvido |

Schemas estritos: campos extras e tipos inválidos são rejeitados com VALIDATION_ERROR. Serviço inexistente gera SERVICE_NOT_FOUND; serviço sem runbook retorna null. Incidente inexistente gera INCIDENT_NOT_FOUND. Falhas de SQLite geram OPS_STORAGE_ERROR, sem expor SQL na CLI. IDs de domínio são strings não vazias; novos IDs de incidentes são UUIDs.

Resumo omitido grava null; resolver novamente preserva primeiro resumo e instante. Filtro open seleciona somente open, não mitigated; all inclui todos os estados. Listas sem correspondência retornam [].

O registro local expõe description, inputSchema e execute. execute chama OpsService, que valida com Zod e usa OpsStore. Não há dependência de SDK de agentes nem integração com um modelo remoto nesta feature.

## HTTP /chat

Apresentação: answer usa Markdown com contagem e itens numerados, rótulos em português, datas UTC e resumos calculados dos registros. Severidades permanecem sev1/sev2/sev3. Valores de estado são traduzidos somente na apresentação (por exemplo open → aberto); data preserva os objetos originais. Listas vazias e registros resolvidos têm mensagens apropriadas; textos persistidos são escapados para não criar marcação indevida. Nenhuma nova mutação, memória ou inferência de causa é introduzida pela formatação.

POST /chat recebe objeto estrito {message: string}, trim, tamanho entre 1 e 2000 caracteres; corpo limitado a 16 KiB. Retorna 200 com {answer: string, action: string|null, data: unknown, mode:"local"}. answer mantém compatibilidade com jq -r '.answer'. action identifica a tool executada; quando null, não houve operação e answer explica o comando/clareza necessários.

Exemplos: "liste serviços", "liste alertas resolvidos", "liste todos os incidentes", "consulte o runbook do checkout", "o p99 do checkout passou de 2 segundos, abra um incidente sev2" e "resolva o incidente <UUID> resumo: recuperação confirmada".

Somente uma operação por mensagem. Abertura exige exatamente um ID de serviço conhecido e uma severity sev1/sev2/sev3. Não deduz severidade do p99, não consulta monitoramento e não usa LLM. Ordens de mutação negadas/condicionais não executam; comandos não suportados retornam ajuda.

Content-Type: application/json recomendado. Para aceitar o exemplo curl -d, esta rota também interpreta JSON bruto sem media type ou com application/x-www-form-urlencoded; isso não habilita decodificação de formulários. Erros: 400 JSON/schema/query, 404 incidente/serviço ausente, 405 método (Allow: POST), 413 corpo excessivo, 415 media type não suportado, 500 falha de armazenamento ou erro interno. /tasks continua exigindo application/json.

### Ciclo de vida

O servidor iniciado por npm run dev disponibiliza /tasks e /chat. A composição HTTP injeta SQLite conforme OPSPILOT_DB/default e fecha a conexão junto com o servidor. O consumidor programático pode usar startApplication(port, {opsPath: ":memory:"}) para testes isolados.

## CLI e composição

npm run ops -- <tool> [objeto-json] executa uma operação, usando OPSPILOT_DB ou ./data/opspilot.db relativo ao diretório atual. Fecha a conexão em finally. stdout contém JSON de sucesso; stderr contém {code,message}. Saídas: 0 sucesso, 2 entrada inválida, 1 erro operacional. Não lê arquivos .env.

createOpsApplication aceita path ou store injetada e devolve store/service/tools/close. Quem cria a composição deve fechar a aplicação; não fechar por chamada de tool num uso prolongado. O benchmark injeta InMemoryOpsStore explicitamente.

## Descrições

Como o texto das seis regras externas não foi fornecido, foram adotados seis critérios locais: finalidade, quando usar, entradas, saídas, efeitos e limites/erros. Todas as tools foram revisadas com esses critérios e todos os campos de entrada possuem descrição. Não se declara equivalência com regras externas ainda desconhecidas.
