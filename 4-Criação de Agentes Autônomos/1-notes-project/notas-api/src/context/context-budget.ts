import { z } from "zod";
import { ChatConfigurationError } from "../domain/llm.js";
import { tokenCountSchema } from "./tokens.js";

export const contextBudgetsSchema = z.strictObject({
  summary: tokenCountSchema, history: tokenCountSchema, memories: tokenCountSchema,
});
export type ContextBudgets = Readonly<z.infer<typeof contextBudgetsSchema>>;
export const DEFAULT_CONTEXT_BUDGETS: ContextBudgets = Object.freeze({ summary: 200, history: 1200, memories: 300 });
export interface ContextBudgetEnvironment {
  CONTEXT_BUDGET_SUMMARY?: string;
  CONTEXT_BUDGET_HISTORY?: string;
  CONTEXT_BUDGET_MEMORIES?: string;
}
const variables = {
  summary: "CONTEXT_BUDGET_SUMMARY", history: "CONTEXT_BUDGET_HISTORY", memories: "CONTEXT_BUDGET_MEMORIES",
} as const;

/** Resolve um snapshot explícito; não consulta process.env nem configurações de provedor. */
export function resolveContextBudgets(environment: ContextBudgetEnvironment, overrides: Partial<ContextBudgets> = {}): ContextBudgets {
  const result = { ...DEFAULT_CONTEXT_BUDGETS };
  for (const field of Object.keys(variables) as (keyof ContextBudgets)[]) {
    const variable = variables[field];
    let value: unknown = overrides[field];
    if (value === undefined) {
      const raw = environment[variable];
      if (raw === undefined) value = DEFAULT_CONTEXT_BUDGETS[field];
      else {
        if (typeof raw !== "string" || !/^[0-9]+$/.test(raw)) throw new ChatConfigurationError(variable);
        value = Number(raw);
      }
    }
    const parsed = tokenCountSchema.safeParse(value);
    if (!parsed.success) throw new ChatConfigurationError(variable);
    result[field] = parsed.data;
  }
  return Object.freeze(result);
}
