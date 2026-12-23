# Spec 03 — Criação do Genkit Flow via MCP (Brag-Bot)

## Prompt para criar o fluxo

Consulte o MCP do Genkit para confirmar a sintaxe da API. Atue como engenheiro
de software sênior especializado em Firebase Genkit. Crie em [flows.ts](../apps/shop/src/flows.ts)
um fluxo TypeScript que transforme um rascunho informal sobre uma realização
profissional em um Brag Document executivo.

Importe `genkit` e `z` de `genkit`, `googleAI` de `@genkit-ai/google-genai` e
`v4` como `uuidv4` de `uuid`. Exporte `bragGeneratorFlow` com `ai.defineFlow`.
Receba `BragInputSchema` e devolva os campos de `BragSchema` com um `id`.

No prompt, atribua ao modelo o papel de Senior Career Consultant especializado
em Planos de Desenvolvimento Individual (IDP) para engenheiros de software.
Peça um texto profissional, objetivo, sem adjetivos emocionais e focado no
impacto. Preserve o idioma do relato. Se faltarem números, deduza o que medir
pela ação descrita. Siga estritamente o JSON de `BragSchema`.

Coloque `input.definition` no fim do prompt. Chame `ai.generate` com o schema
de saída. Se a resposta for inválida, lance um erro com `throw new Error`.
Acrescente `id: uuidv4()` aos dados válidos.

## Como funciona

| Parte | O que faz e por quê |
| --- | --- |
| MCP do Genkit | Permite consultar a documentação enquanto se escreve o código. |
| `BragInputSchema` | Verifica se há texto em `definition` antes de chamar a IA. |
| `googleAI` e `ai.generate` | Enviam o relato e as regras de escrita ao Gemini. |
| `BragSchema` | Organiza título, contexto, impacto, métricas e tecnologias para a aplicação ler cada parte separadamente. |
| `safeParse` | Confere a resposta e permite interromper o fluxo se faltar algum campo obrigatório. |
| `uuidv4()` | Cria um identificador único para localizar a conquista mesmo que outra tenha o mesmo título. |

## Exemplo para testar

Com a chave `GOOGLE_API_KEY` no arquivo `.env` da raiz, execute
`npm run genkit:ui`, abra `bragGeneratorFlow` e use esta entrada.

```json
{
  "definition": "Automatizei o deploy com GitHub Actions e a equipe parou de publicar manualmente."
}
```

O relato permite registrar que a equipe eliminou uma etapa manual. Em
`metrics`, a IA pode sugerir medir o tempo gasto por deploy. Afirmar que a equipe
economizou duas horas seria inventar um valor que o relato não fornece.
