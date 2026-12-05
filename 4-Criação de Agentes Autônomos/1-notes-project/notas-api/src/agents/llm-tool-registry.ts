import { ApprovalRequired } from "../service/mutation-gate.js";
import { z } from "zod";
import type { createOpsTools } from "./tools.js";
import { ValidationError } from "../domain/errors.js";
import { IncidentNotFoundError } from "../domain/incident.js";
import { ServiceNotFoundError } from "../domain/ops.js";
import type { FunctionToolDefinition } from "../llm/model-client.js";

export type OpsTools = ReturnType<typeof createOpsTools>;
export type ToolName = keyof OpsTools;
export interface ToolObservation {
  status: "success" | "rejected" | "error";
  value: unknown;
  code?: string;
}
export function rejected(code: string): ToolObservation {
  return { status: "rejected", code, value: { error: { code, message: "Chamada de ferramenta rejeitada; revise o pedido e os argumentos." } } };
}
export class LlmToolRegistry {
  readonly definitions: FunctionToolDefinition[];
  constructor(private readonly tools: OpsTools) {
    this.definitions = Object.entries(tools).map(([name, tool]) => ({
      type: "function",
      function: { name, description: tool.description, parameters: z.toJSONSchema(tool.inputSchema, { io: "input", target: "draft-07" }) },
    }));
  }
  serviceIds(): string[] { return this.tools.list_services.execute().map(row => row.id); }
  parse(name: string, raw: string): { name: ToolName; args: Record<string, unknown> } | ToolObservation {
    if (!Object.hasOwn(this.tools, name)) return rejected("UNKNOWN_TOOL");
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return rejected("INVALID_TOOL_ARGUMENTS"); }
    const parsed = this.tools[name as ToolName].inputSchema.safeParse(input);
    if (!parsed.success) return rejected("INVALID_TOOL_ARGUMENTS");
    return { name: name as ToolName, args: parsed.data };
  }
  async execute(name: ToolName, args: Record<string, unknown>, signal: AbortSignal): Promise<ToolObservation> {
    signal.throwIfAborted();
    try {
      const value = name === "check_provider_status"
        ? await this.tools.check_provider_status.execute(args, signal)
        : await this.tools[name].execute(args);
      signal.throwIfAborted();
      return { status: "success", value };
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ApprovalRequired) throw error;
      if (error instanceof ValidationError || error instanceof IncidentNotFoundError || error instanceof ServiceNotFoundError) {
        return { status: "error", code: error.code, value: { error: { code: error.code, message: "A operação não pôde ser concluída; revise os argumentos e o cadastro." } } };
      }
      throw new Error("Falha interna ao executar ferramenta.");
    }
  }
}
