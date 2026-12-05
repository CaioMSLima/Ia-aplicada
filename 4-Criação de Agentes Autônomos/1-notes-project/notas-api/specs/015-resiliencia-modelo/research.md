# Pesquisa 015 — Resiliência de modelo

Data: 2026-11-01. Status: pesquisa consolidada na implementação autorizada; revisões humanas pendentes. Seções 1/2 preservam a pesquisa do planejamento; evidência nova na seção 4.

Referências: [spec](./spec.md), [plano](./plan.md), [dados](./data-model.md), [contratos](./contracts/README.md), [validação](./quickstart.md).

## 1. Fontes e limites

Consolidação histórica: o [cliente nativo](../../src/llm/openrouter-client.ts) sanitiza falhas cedo; o [roteador](../../src/llm/route-model.ts) usa withStructuredOutput com retries zerados e guarda de um envio. A [composição](../../src/chat-application.ts) compartilha o cliente de geração com resumo/aprendizado. Sob P-1, separar essas políticas em vez de envolver o cliente compartilhado indiscriminadamente.

Pesquisa nova: Context7 resolveu LangChain.js para `/websites/langchain_oss_javascript`, fonte de reputação alta e conteúdo JavaScript relevante. A consulta sobre withRetry/withFallbacks e cancelamento retornou principalmente [tolerância a falhas de nós](https://docs.langchain.com/oss/javascript/langgraph/fault-tolerance) e [middleware](https://docs.langchain.com/oss/javascript/langchain/middleware/built-in). Apoiam distinguir falhas transitórias de cancelamento, mas não provam opções do Runnable pedido. Não usar retryPolicy de nó como substituto.

Evidência exata: tipos/código do **core 1.3.2 instalado**, versão direta fixada no [manifesto](../../package.json):

- `dist/runnables/base.d.ts`: withRetry aceita stopAfterAttempt/onFailedAttempt e retorna RunnableRetry. WithFallbacks aceita array ou objeto. RunnableRetry declara constructor público e _invoke protegido, superfície para investigar especialização sem imports internos.
- `dist/runnables/base.js`: retry usa retries = maxAttemptNumber - 1 e randomize true; não passa signal à espera nem expõe configuração de temporização.
- `dist/utils/p-retry/index.js`: default minTimeout 1.000 ms, factor 2 e multiplicador aleatório entre 1 e 2; retryAfterMs no erro pode alongar a espera. Não é possível prometer 500 ms só com opções públicas do wrapper padrão.
- WithFallbacks verifica signal antes de cada Runnable, captura erros sem filtro e lança o primeiro erro no esgotamento. Registro/guarda são necessários para não ocultar erro posterior de limite.

Esses caminhos são evidência local da versão instalada, não imports autorizados. Inspeção estática não comprova a extensão executável. Não houve consulta ao OpenRouter real ou certificação de modelos.

## 2. Decisões

**D-1 — Uma inferência:** centralizar política para ambos os transportes. Retry de nó/grafo pode repetir contexto, planos, ferramentas e efeitos; rejeitado.

**D-2 — Duas primárias/uma reserva:** um retry transitório, 500 ms canceláveis e sem jitter. Até três envios por inferência, sujeitos ao teto global; sem novos ajustes de ambiente ou retry externo do conjunto.

**D-3 — Extensão controlada:** a fábrica cria Runnable de tentativa cujo withRetry constrói especialização de RunnableRetry com invocação limitada/relógio do turno. Não chamar também o _invoke padrão. Manter withFallbacks público, reserva sem retry e apenas invocação individual. Validar tipagem e comportamento antes da integração; se incompatível, revisar decisão.

Rejeitados: opções inexistentes no withRetry; p-retry privado; editar node_modules; somar espera própria ao backoff interno; usar stopAfterAttempt 1 com segundo loop externo; aceitar default não cancelável silenciosamente.

**D-4 — Classificar antes de sanitizar:** descritor interno fechado; status/códigos inequívocos autorizam recuperação. Saída inválida/capacidade específica vai direto à reserva. Rede/408/429/5xx transitórios têm retry. Credencial, crédito/quota permanente e payload inválido encerram. Sem regex em texto livre. Detalhes nos [contratos](./contracts/README.md).

**D-5 — Contar no envio:** mover incremento lógico para admissão física, medir payload e finalizar usage exatamente uma vez. Uso válido de saída inválida também conta; envio sem usage torna total null. Não medir apenas a tentativa que recuperou.

**D-6 — Identidade do texto final:** envelope com ID configurado/efetivo opcional. Review substitui texto e identidade; roteador/plano não determinam modelUsed. Sem ID efetivo, usar configurado e explicitar limitação de alias. Sem lastModelUsed global.

**D-7 — Diagnóstico de erro:** diagnostics.trace opcional com somente eventos fallback validados. Em 503 ou erro de domínio já traduzido após troca, preservar diagnóstico sem alterar status específico. CLI usa mesma projeção. Sem trace completo, prompt, cause, usage parcial ou modelo vencedor fictício.

**D-8 — Dependências existentes:** geração continua nativa; roteador mantém ChatOpenAI/JSON Schema estrito. Não migrar SDK, atualizar pacote ou incluir auxiliares na política.

## 3. Lacunas registradas no planejamento

- Q-1 segue sem resposta: alcance de roteador + três estratégias é premissa.
- Política, extensão e diagnóstico aditivo aguardam revisão humana.
- Implementação deve verificar propagação de response.model/response_metadata no SDK com fixtures do transporte. Preferir model validado da resposta HTTP se o SDK não o propagar; model_name de configuração não prova ID efetivo.
- Sem catálogo implementado de capacidades. Fixtures devem fixar códigos estruturados reconhecidos; 400/404 desconhecidos são terminais, não analisados por mensagem.
- Testes futuros devem provar cancelamento, ordem, contagem e ausência de replay. Resultados da feature 014 não validam a 015.

## 4. Evidências e decisões da implementação

Context7 foi consultado novamente para LangChain.js e OpenRouter. Para o provedor, selecionado `/websites/openrouter_ai`, documentação oficial de reputação alta. Fontes: [erros](https://openrouter.ai/docs/api_reference/errors-and-debugging), [resposta de completions](https://openrouter.ai/docs/api_reference/overview) e [require_parameters](https://openrouter.ai/docs/guides/routing/provider-selection).

| Evidência | Decisão implementada |
| --- | --- |
| 400 parâmetros inválidos, 401 credencial, 402 crédito, 403 permissão/moderação; sem código inequívoco de capacidade/modelo em 400/404 na fonte consultada | Terminais, sem retry/reserva. Nenhuma regex em mensagem. A limitação da evidência permanece explícita, sem catálogo inventado. |
| 408 prazo do pedido upstream, 429 rate limit, 502 modelo indisponível/resposta inválida, 503 nenhum provider atende requisitos | Retry limitado no primário e, depois, reserva, respeitando prazo/budget globais. 5xx é categoria upstream. |
| Falha de provider pode vir em HTTP 200 com choices[].finish_reason=error e código numérico | Não aceitar conteúdo parcial como sucesso; classificar o código antes de validar a resposta. |
| response.model identifica modelo usado; usage.prompt_tokens é consumo do provedor | Extrair da resposta HTTP de cada tentativa, independentemente de metadados opcionais inválidos. Ausência/ID inválido usa configurado; usage inválido torna total desconhecido. |
| SDK OpenAI pode lançar $ZodError na validação anterior ao parsed retornado | Classificar exceção Zod/parser após resposta recebida como invalid_output, sem publicar raw ou remover schema. |

V-1 foi comprovado por typecheck e [testes reais da extensão](../../src/llm/turn-retry.test.ts) usando as versões fixadas. V-2 foi encerrado de forma conservadora: apenas status documentados e campos model/usage comprovados em fixtures; desconhecidos permanecem terminais. Os motivos específicos de capacidade/modelo continuam reservados, sem alegar detecção implementada.

[Testes da fábrica](../../src/llm/model.test.ts), [grafo](../../src/graph/model-resilience.test.ts) e [HTTP](../../src/http/model-resilience-routes.test.ts) verificam consumo, cancelamento, identidade, diagnóstico e ausência de replay. O cliente auxiliar foi exercitado junto com fallback do grafo, provando que resumo/aprendizado não herdam a política. Sem consulta ao OpenRouter real ou certificação de modelo. Q-1/revisões permanecem pendentes; implementação usa P-1 por autorização expressa. Comandos/resultados em [validação](./validation.md).
