# Contratos propostos — Feature 011

Estado em 2026-10-30: contratos implementados com OpenRouter atual. Campo de input real é normalizado de usage.prompt_tokens; nenhuma dependência LangChain adicionada. A exceção legada ao fim foi adotada para preservar injeções existentes; revisão humana final pendente.

Referências: [especificação](../spec.md), [plano](../plan.md), [modelo](../data-model.md).

## POST /chat

Entrada permanece `{ "userId": "operador", "message": "Olá", "conversationId": "UUID opcional" }`, sujeita aos schemas atuais. Não introduzir parâmetros de medição controlados pelo cliente.

Novos campos de saída, dentro de `metrics` (demais campos preservados):

```json
{
  "promptTokens": 240,
  "contextBreakdown": {
    "estimated": true,
    "method": "chars/4",
    "scope": "turn",
    "system": 50,
    "history": 30,
    "memories": 20,
    "currentMessage": 10,
    "toolDefinitions": 80,
    "toolMessages": 40,
    "total": 230
  }
}
```

Exemplo ilustrativo, sem garantia de igualdade entre 240 real e 230 estimado. `promptTokens: null` significa que pelo menos uma chamada não tinha usage utilizável; zero é válido e também representa modo local sem modelo. O modo local usa as mesmas chaves de breakdown com valores numéricos zero.

`toolMessages` inclui solicitações de ferramentas e observações reenviadas ao modelo. Os outros campos correspondem à origem explícita da mensagem. Estimativas são soma por turno, incluindo reenvios. Detalhes da serialização constam no [plano](../plan.md).

Erros HTTP existentes são preservados. Usage ausente/inválido isoladamente não cria erro. Nenhum payload, texto de prompt ou detalhe de credencial entra no envelope das métricas.

## Cliente e estimador

`estimateTokens(text: string): number`: comprimento JavaScript dividido por quatro, arredondado para cima. Função pura, sem chamada externa ou configuração global.

As variantes `final` e `tools` de ModelReply recebem `usage?: { promptTokens: number | null }`. O adaptador existente usa usage.prompt_tokens; LangChain, caso confirmado, usa usage_metadata.input_tokens. Não usar total_tokens nem completion_tokens como substitutos.

## Script

Localização proposta: `scripts/conversa-longa.sh`. Configuração: CHAT_URL, CHAT_USER_ID, CHAT_TURNS. Sucesso gera uma linha por turno: `turno=1 promptTokens=240`; valor null gera `turno=2 promptTokens=indisponivel`. stdout só contém as linhas de resultado. stderr recebe erros sanitizados; primeira falha encerra com status não zero. Reutilizar UUID da primeira resposta e validar a associação das seguintes respostas à mesma conversa.

## Pendência de compatibilidade

Fakes e estratégias externas antigas podem omitir instrumentação. O serviço aceita essas respostas e usa null para promptTokens/contextBreakdown omitidos no modo LLM, mantendo produção instrumentada completa. Não inventa estimativas ausentes. Revisão humana final dessa opção permanece pendente.
