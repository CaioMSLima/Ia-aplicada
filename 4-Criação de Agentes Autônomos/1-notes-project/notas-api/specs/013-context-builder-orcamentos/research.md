# Pesquisa e decisões — ContextBuilder

Data: 2026-10-31. Status: decisões implementadas e validadas; análise inicial preservada abaixo. Ver [evidências](./validation.md).
Referências: [plano](./plan.md), [spec](./spec.md), [dados](./data-model.md), [contratos](./contracts/README.md).

## Fontes inspecionadas

| Fonte local | Constatação | Consequência |
| --- | --- | --- |
| [chat-contracts](../../src/service/chat-contracts.ts) | Helpers montam resumo, histórico, memórias e atual, sem sistema | Substituir os helpers para não manter composição paralela |
| [llm-chat-strategy](../../src/service/llm-chat-strategy.ts) | Acrescenta sistema e mantém transcript de ferramentas em várias chamadas | Consumir base pronta; não podar assistant/tool |
| [local-chat-responder](../../src/service/local-chat-responder.ts) | Interpreta apenas atual e informa consumo zero | Preparação comum não pode inventar envio ao modelo |
| [conversation-chat](../../src/service/conversation-chat.ts) | Obtém janela 8/resumo e publica contagens antes de qualquer poda | Preparar aqui e publicar quantidades selecionadas |
| [tokens](../../src/context/tokens.ts) | Soma ceil(JSON da mensagem / 4) por fonte e por envio | Compartilhar cálculo exato, mantendo scope turn no acumulador |
| [chat-application](../../src/chat-application.ts) | Composição injeta estratégia, recursos e ambiente | Resolver limites antes dos recursos, mesmo com estratégia explícita |
| [config](../../src/llm/config.ts), [startup](../../src/index.ts) | Ambiente tipado/copiado precisa transportar opções novas | Incluir três variáveis sem ler .env |
| [memórias](../../src/domain/memory.ts) | Recall fornece id/fact/score, top-3 e ordenação determinística | Cortar por score sem carregar embedding no prompt |
| [métricas CLI](../../src/chat-metrics.ts) | Formata apenas campos conhecidos | Acrescentar schema e exibição sanitizada dos cortes |
| [sumarização 012](../012-sumarizacao-historico/plan.md) | Resumo persistido e janela dependem de snapshot/cursor | Poda ocorre só na projeção do contexto |

Nenhuma consulta externa foi necessária: esta etapa trata de contratos e lógica próprios, sem introduzir SDK, API ou versão de biblioteca. A implementação deve reutilizar padrões já usados no projeto; dúvida nova sobre API de biblioteca requer consulta via Context7 conforme instruções do projeto.

## Decisões e alternativas

### Preparar antes da estratégia

Escolha: ConversationChat chama builder uma vez e entrega contrato preparado obrigatório. Estratégias diretas/testes migram para o mesmo contrato.

Alternativa rejeitada: podar no serviço e novamente na estratégia. Tornaria contagens ambíguas e poderia duplicar rótulos/atual. Preparar somente na estratégia também deixaria modo local e fakes sem garantia comum de seleção.

### Medida compartilhada

Escolha: mesma representação serializada e mesma função por mensagem do ContextMeter. Source é proveniência interna e não faz parte da mensagem medida. Não adicionar delimitadores de array que o medidor atual não conta.

Alternativa rejeitada: medir só content ou instalar tokenizer. A primeira opção ignora overhead; a segunda mudaria método e escopo da feature.

### Configuração e limite superior

Escolha: override tipado por campo > ambiente explícito/capturado > default; inteiro decimal seguro não negativo. Zero omite seção. Inteiro seguro basta, pois não há alocação proporcional ao teto.

Alternativa rejeitada: fallback em valor inválido ou teto operacional arbitrário. Falhas precisam ser visíveis e a feature não autoriza limitar sistema/atual.

### Política de retenção

Escolha: sufixo cronológico de mensagens inteiras; memórias em ordem decrescente de score com empate pelo índice original; resumo como prefixo de linhas físicas completas. Linhas usam separadores originais.

Alternativas rejeitadas: remover por tamanho, backfill com histórico antigo menor, corte parcial de fatos e nova chamada ao sumarizador. Mudariam a política solicitada.

### Observabilidade

Escolha: metrics.contextPruning com contadores uma vez por preparação, enquanto contextBreakdown mede envios por turno. Local pode ter contexto selecionado e consumo zero simultaneamente.

Alternativa rejeitada: acumular cortes a cada chamada ou usar custo preparado como promptTokens. Confundiria preparação, envio e usage real.

## Limitações e pendências reais

- Plano e especificação aguardam revisão humana. A implementação posterior tem [evidências de execução](./validation.md).
- Os três tetos não cobrem sistema, atual ou ferramentas; não garantem compatibilidade com a janela do provedor.
- Descarte de linhas finais pode retirar fatos importantes do resumo enviado; persistência permanece intacta.
- Mudança do contrato interno exige localizar e migrar todos os consumidores na implementação, incluindo exemplos.
- A estrutura histórica das instruções cita 1-notas-api/, mas o package.json inspecionado está na raiz deste workspace. Executar os comandos nessa raiz, sem criar outro projeto.

## Consulta na implementação

A skill Context7 foi usada na implementação para conferir validação numérica em Zod 4, com resolução /colinhacks/zod e consulta focada em safeParse, objetos estritos e números finitos/inteiros seguros sem coerção. A [documentação oficial de números](https://zod.dev/api#numbers) confirma que z.number rejeita NaN/Infinity. Reutilizados os schemas/padrões existentes; sem nova dependência.
