import type { OpsChat } from "./ops-chat.js";
import type { ChatStrategy, StrategyInput } from "./chat-contracts.js";
import { emptyContextBreakdown } from "../context/tokens.js";

/** O interpretador local executa somente o comando atual. */
export class LocalChatResponder implements ChatStrategy {
  readonly accountsUsage = true;
  readonly mode = "local" as const;
  constructor(private readonly chat: OpsChat) {}
  run(input: StrategyInput) {
    const result = this.chat.respond({ message: input.message });
    return { ...result, trace: [{ type: "answer" as const, node: "local" as const, content: result.answer }], metrics: { modelUsed: null, promptTokens: 0, contextBreakdown: emptyContextBreakdown() } };
  }
}
