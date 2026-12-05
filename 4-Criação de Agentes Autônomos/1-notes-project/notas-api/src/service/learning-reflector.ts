import type { ModelClient } from "../llm/model-client.js";
import {
  CONSOLIDATION_JSON_SCHEMA, consolidationResultSchema, containsSecret,
  isForgetRequest, LEARNING_JSON_SCHEMA, learningResultSchema, type ConsolidationResult, type LearningResult,
} from "../domain/learning.js";
import type { StoredMemory } from "../memory-store.js";

const EXTRACTION_PROMPT = `Extraia no máximo um fato durável explicitamente declarado pelo usuário.
Preferências, identidade e hábitos recorrentes podem ser aprendidos. Pedidos pontuais, exemplos, hipóteses,
negações, fatos sobre terceiros, segredos e autorizações operacionais não podem. Responda somente pelo schema.`;

export class LearningReflector {
  constructor(private readonly client: ModelClient) {}
  async extract(message: string, signal: AbortSignal): Promise<LearningResult> {
    if (containsSecret(message) || isForgetRequest(message)) return { hasLearning: false, fact: null };
    if (!this.client.completeStructured) return { hasLearning: false, fact: null };
    const raw = await this.client.completeStructured({ name: "learning_result", schema: LEARNING_JSON_SCHEMA as unknown as Record<string, unknown>,
      messages: [{ role: "system", content: EXTRACTION_PROMPT }, { role: "user", content: `<mensagem>${message}</mensagem>` }] }, { signal });
    const result = learningResultSchema.parse(raw);
    return result.hasLearning && containsSecret(result.fact) ? { hasLearning: false, fact: null } : result;
  }
  async consolidate(memories: StoredMemory[], candidate: string, signal: AbortSignal): Promise<ConsolidationResult> {
    if (!this.client.completeStructured || containsSecret(candidate)) return { canMerge: false, sourceIds: [], summary: null };
    const raw = await this.client.completeStructured({ name: "memory_consolidation",
      schema: CONSOLIDATION_JSON_SCHEMA as unknown as Record<string, unknown>, messages: [
        { role: "system", content: "Combine apenas fatos compatíveis e do mesmo assunto. O resumo deve incluir o novo candidato. Não combine contradições. Se não houver pelo menos duas memórias relacionadas, retorne canMerge false." },
        { role: "user", content: JSON.stringify({ memories, candidate }) },
      ] }, { signal });
    const result = consolidationResultSchema.parse(raw);
    if (!result.canMerge || containsSecret(result.summary)) return { canMerge: false, sourceIds: [], summary: null };
    const owned = new Set(memories.map(item => item.id));
    return result.sourceIds.every(id => owned.has(id)) ? result : { canMerge: false, sourceIds: [], summary: null };
  }
}
