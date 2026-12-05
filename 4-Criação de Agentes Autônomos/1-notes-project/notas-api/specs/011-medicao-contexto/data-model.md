# Modelo de dados proposto — Feature 011

Estado em 2026-10-30: implementado sob comando do usuário. Uso real normalizado do OpenRouter atual; confirmação específica de LangChain e revisão final pendentes. Estratégias LLM legadas recebem null para ambos os novos campos quando omitidos; estratégias padrão são instrumentadas. As descrições abaixo preservam a origem das propostas.

Referências: [plano](./plan.md), [especificação](./spec.md), [contratos](./contracts/README.md).

## Tipos e validações

- `TokenCount`: número inteiro seguro, não negativo, finito. Schema proposto: `z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)`.
- `ModelUsage`: objeto interno `{ promptTokens: TokenCount | null }`; opcional em ambas as variantes de ModelReply. Ausência equivale a indisponível, não zero. Não propagar payload bruto.
- `ContextSource`: `system | history | memories | currentMessage | toolDefinitions | toolMessages`.
- `ContextBreakdown`: `{ estimated: true, method: "chars/4", scope: "turn", system, history, memories, currentMessage, toolDefinitions, toolMessages, total }`; todos os campos numéricos usam TokenCount. Refinamento exige `total` igual à soma das seis fontes. Objeto estrito.
- `ContextMetrics`: `{ promptTokens: TokenCount | null, contextBreakdown: ContextBreakdown }`. Mesclar aos campos de métricas atuais; não tornar todo o envelope estrito a ponto de descartar métricas existentes.
- Proveniência interna: `{ message: ModelMessage, source }`, com `toolDefinitions` medida separadamente. Fonte atribuída na composição, não inferida pelo texto.

## Acumulador por turno

Estado inicial: soma real zero, cobertura completa, todas as estimativas zero. Antes de cada chamada, acrescentar estimativas do snapshot enviado. Após resposta, acrescentar contagem válida ou marcar cobertura incompleta de forma irreversível nesse turno. Na conclusão: emitir soma se completa, senão null. Um novo turno cria novo estado. Não persistir o acumulador em Store ou compartilhar com jobs de aprendizado.

Modo local sem modelo emite zeros. Cancelamento/falha não emite resposta de sucesso com consumo parcial. Estratégias LLM legadas sem instrumentação são exceção de compatibilidade proposta: não inventar breakdown, manter ambos indisponíveis até sua atualização; produção instrumentada sempre emite o objeto completo.

## Extração tolerante

Ler `usage.prompt_tokens` da resposta OpenRouter como unknown e fazer safeParse independente da validação de choices. Usage malformado, ausente ou null produz `promptTokens: null`. Não exigir completion_tokens/total_tokens para aceitar prompt_tokens válido. Não somar novamente detalhes de cache ao total de entrada reportado.

Se LangChain for escolhido, normalizar `usage_metadata.input_tokens` para o mesmo contrato, após revisão do adaptador. Não introduzir essa dependência implicitamente.

Sem novas tabelas, migrações, variáveis de segredo ou entidades persistentes.
