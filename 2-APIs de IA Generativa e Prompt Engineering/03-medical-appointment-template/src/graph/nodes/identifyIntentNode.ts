import type { GraphState } from '../graph.ts';
import { getSystemPrompt, getUserPromptTemplate, IntentSchema } from '../../prompts/v1/identifyIntent.ts';
import { professionals } from '../../services/appointmentService.ts';
import { OpenRouterService } from '../../services/openRouterService.ts';

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function identifyIntentLocally(input: string): Partial<GraphState> {
  const normalizedInput = normalize(input);
  const intent = /\b(cancelar|cancele|desmarcar|desmarque)\b/.test(normalizedInput)
    ? 'cancel'
    : /\b(agendar|agende|marcar|marque)\b/.test(normalizedInput)
      ? 'schedule'
      : 'unknown';
  const professional = professionals.find(({ name }) => normalizedInput.includes(normalize(name)));
  const patientMatch = input.match(
    /(?:meu nome\s+[ée]\s+|sou\s+)([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*?)(?=\s+(?:e\s+(?:quero|gostaria)|quero|para|com|que\s+tenho)|[,.;]|$)/i
  );
  const timeMatch = normalizedInput.match(/(?:as|a)\s*(\d{1,2})(?:[:h](\d{2}))?(?:\s*horas?)?/i);

  let datetime: string | undefined;
  if (timeMatch) {
    const date = new Date();
    if (/\bamanha\b/.test(normalizedInput)) date.setDate(date.getDate() + 1);
    date.setUTCHours(Number(timeMatch[1]), Number(timeMatch[2] ?? 0), 0, 0);
    datetime = date.toISOString();
  }

  return {
    intent,
    professionalId: professional?.id,
    professionalName: professional?.name,
    patientName: patientMatch?.[1]?.trim(),
    datetime,
  };
}

export function createIdentifyIntentNode(llmClient: OpenRouterService) {
  return async (state: GraphState): Promise<GraphState> => {
    console.log(`🔍 Identifying intent...`);
    try {
      const input = state.messages.at(-1)!.text;
      const systemPrompt = getSystemPrompt(professionals);
      const userPrompt = getUserPromptTemplate(input);
      const result = await llmClient.generateStructured(
        systemPrompt,
        userPrompt,
        IntentSchema
      );

      if (!result.success) {
        if (result.error?.includes('429') || result.error?.includes('Rate limit exceeded')) {
          console.warn('OpenRouter rate limit reached; using local intent extraction.');
          return identifyIntentLocally(input) as GraphState;
        }
        console.error('❌ Error in identifyIntent node:', result.error);
        return {
          ...state,
          intent: 'unknown',
          error: result.error,
        };
      }

      const intentData = result.data!;
      console.log(`✅ Intent identified: ${intentData.intent}`);
      return {
        ...intentData,
      };
    } catch (error) {
      console.error('❌ Error in identifyIntent node:', error);
      return {
        ...state,
        intent: 'unknown',
        error: error instanceof Error ? error.message : 'Intent identification failed',
      };
    }
  };
}
