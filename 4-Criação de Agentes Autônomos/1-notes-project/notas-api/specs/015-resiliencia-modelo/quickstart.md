# Execução e validação 015 — Resiliência de modelo

Status: política implementada e validada em Node 22.20.0: typecheck e 349 testes passaram. Revisões humanas e Q-1 permanecem pendentes; alcance P-1. Ver [evidências](./validation.md).

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md).

## 1. Comandos existentes

Na raiz que contém o [package.json](../../package.json), usar Node 22 com node:sqlite e dependências instaladas. Não criar pasta adicional 1-notas-api: é o nome do pacote.

```powershell
node --version
npm run typecheck
npm test
```

Esses scripts existem. A validação registrada usou diretamente o executável Node 22 e os mesmos entrypoints dos scripts para evitar o Node 24 padrão do terminal. Testes com :memory: para SQLite, transportes/relógio fake e servidor HTTP em loopback, sem provedor externo, chave real ou .env. Nenhum rascunho alheio foi corrigido para passar checks.

## 2. Matriz de cobertura

| Grupo / aceite | Evidência esperada |
| --- | --- |
| Runnable / CA-2, CA-8 | Especialização tipada e composição real sobre fakes; máximo duas primárias; 500 ms exatos no relógio fake; sem timer interno adicional; abort remove timer e proíbe envio; sem imports privados. |
| Configuração / CA-1 | Reserva ausente/distinta/trim/vazia/igual/tipo inválido; local sem chave; preflight antes de recursos em servidor, CLI e composição direta. |
| Recuperação / CA-2, CA-3 | Inicial aceita; retry primário recupera sem fallback; duas falhas e reserva; ausência de reserva; reserva falha sem retry; nova inferência volta ao primário. |
| Saída / CA-4 | Parsed null/schema, final vazio, plano acima do limite/com tools, review com tools e lote inválido; mesmo snapshot funcional/schema na reserva; sem ferramenta de saída inválida. |
| Classificação / CA-4, CA-8 | Rede/408/429/5xx; capacidade/modelo reconhecido; 400 genérico, 401/403, quota permanente e erro de programação terminais; erro terminal da reserva não oculto pelo primeiro erro do core. |
| Trace / CA-3, CA-6, CA-10 | Um evento por reserva enviada; nó correto nos seis passos; ID por inferência; ordem antes de route/action/answer; evento sobrevive à exceção sem duplicação de Annotation. |
| Identidade / CA-5 | Primário/reserva final; ID efetivo/configurado; reserva anterior não determina final; review substitui draft; local null; whitelist HTTP/CLI. |
| Consumo / CA-7 | Cada envio contado/medido uma vez, inclusive erro; usage de saída inválida contado; envio sem usage torna total null; tentativa recusada não conta; pruning e auxiliares separados. |
| Limites / CA-8 | Restam 0/1/2 envios; negar seguinte com 422 sem evento fictício; prazo na espera/troca →504; cancelamento antes/durante envio, resposta tardia e nenhum timer/listener residual. |
| Efeitos / CA-9 | Mutação seguida de recuperação sem replay; preservar orçamento de tools, flag, IDs e observação; falha final sem rollback fictício. |
| HTTP/CLI / CA-6 | 503 MODEL_UNAVAILABLE, sem append/answer/modelUsed; diagnóstico só fallback; manter erros específicos após troca; sem chave/prompt/cause. |
| Concorrência / CA-10 | Turnos intercalados sem mistura de modelos, uso, IDs, contadores ou eventos. |
| Regressão / CA-11 | Três estratégias, override, roteamento, contexto, autorização, persistência, local, fechamento; resumo/aprendizado sem herdar reserva; typecheck e suíte completa Node 22. |

Observar body.model e snapshot no transporte fake; usar fixtures de model efetivo/usage quando necessário. Comparar equivalência estrutural funcional, sem campos técnicos variáveis. Não alterar Math.random global nem esperar 500 ms reais.

## 3. Operação

Ambiente: CHAT_MODE=llm, OPENROUTER_MODEL e opcional OPENROUTER_MODEL_FALLBACK. Chave segue entrada segura existente; não colocá-la em comandos/logs/arquivos. Operador escolhe modelos compatíveis com tools/JSON Schema; os testes fake não certificam modelo real. Ausência da reserva mantém retry; valor informado vazio/igual ao primário impede startup.

Comandos disponíveis para uso manual:

```powershell
npm run dev -- --port 3000
```

Em outro terminal, entrada já compatível:

```powershell
$chatBody = @{ message = 'quantos alertas críticos?'; userId = 'u-42' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/chat' -Method Post -ContentType 'application/json' -Body $chatBody
```

Conferir metrics.modelUsed e fallback quando troca realmente ocorrer. CLI: `npm run chat`. ID efetivo vem do payload HTTP validado; se ausente, usar configurado sem inferir backend de alias. Sucesso real não exercita falhas/limites: usar fakes. Não provocar mutações reais para testar fallback nem reenviar turno automaticamente.

## 4. Evidências e passagem de fase

Versão Node, comandos, resultados e limites reais constam em [validation.md](./validation.md). Falha de ferramenta/entrada/conversa não ensaia fallback. Resultados da feature 014 não são evidência da 015.

Revisões humanas continuam pendentes. /speckit.implement autorizou executar as tarefas técnicas sob P-1 sem registrar aprovação dos documentos. Não foi criado example.ts: as fixtures e testes executáveis já demonstram a API com transporte fake. Motivos específicos de capacidade/modelo não são detectados por texto livre; 400/404 desconhecidos são terminais, conforme [pesquisa](./research.md).
