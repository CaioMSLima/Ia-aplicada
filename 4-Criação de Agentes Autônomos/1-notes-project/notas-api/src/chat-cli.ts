import { strategyIdSchema, type StrategyId } from "./domain/chat-routing.js";
import { validate } from "./domain/validate.js";
import { ValidationError } from "./domain/errors.js";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createOpsApplication } from "./ops-application.js";
import { createChatApplication, preflightChatApplication } from "./chat-application.js";
import { prepareStartupEnvironment } from "./index.js";
import { isEntrypoint } from "./entrypoint.js";
import { formatChatMetrics, formatChatFailure } from "./chat-metrics.js";

export function parseChatStrategy(args: string[]): StrategyId | undefined {
  if (!args.length) return undefined;
  if (args.length !== 2 || args[0] !== "--strategy") throw new ValidationError([{field:"args",message:"Uso: npm run chat -- [--strategy react|planExecute|reflect|team]"}]);
  return validate(strategyIdSchema, args[1]);
}
export async function runInteractiveChat(args: string[] = []): Promise<void> {
  const strategy = parseChatStrategy(args);
  const environment = await prepareStartupEnvironment();
  preflightChatApplication({ environment });
  const path = process.env.OPSPILOT_DB ?? "./data/opspilot.db";
  const ops = createOpsApplication({ path });
  const app = createChatApplication(ops.tools, { path, environment, summaryOptions: {
    onSummaryEvent: event => { stdout.write("\n[Evento summarize] " + JSON.stringify(event) + "\n"); },
  } });
  const terminal = createInterface({ input: stdin, output: stdout });
  let conversationId: string | undefined;
  try {
    const typed = (await terminal.question("Seu identificador [caio]: ")).trim();
    const userId = typed || "caio";
    stdout.write("\nConversa iniciada. Use /nova para começar outra conversa e /sair para encerrar.\n\n");
    for (;;) {
      const message = (await terminal.question("Você: ")).trim();
      if (!message) continue;
      if (message.toLowerCase() === "/sair") break;
      if (message.toLowerCase() === "/nova") {
        conversationId = undefined;
        stdout.write("Nova conversa iniciada. Suas memórias continuam disponíveis.\n\n");
        continue;
      }
      try {
        const response = await app.chat.respond({ userId, message, ...(strategy ? {strategy} : {}), ...(conversationId ? { conversationId } : {}) });
        conversationId = response.conversationId;
        stdout.write(`\nAssistente: ${response.answer}\n\n`);
        stdout.write(formatChatMetrics(response.metrics) + "\n");
        for (const event of response.trace ?? []) {
          // summarize já é apresentado pelo callback pós-commit.
          if (event.type !== "summarize") stdout.write("[Trace] " + JSON.stringify(event) + "\n");
        }
      } catch (error) {
        stdout.write(formatChatFailure(error));
      }
    }
  } finally {
    terminal.close();
    await app.learning?.drain();
    app.summaries.close();
    await app.summaries.drain();
    app.close();
    ops.close();
  }
}

if (isEntrypoint(import.meta.url)) {
  void runInteractiveChat(process.argv.slice(2)).catch(error => {
    process.stderr.write((error instanceof Error ? error.message : "Não foi possível iniciar o chat.") + "\n");
    process.exitCode = 1;
  });
}
