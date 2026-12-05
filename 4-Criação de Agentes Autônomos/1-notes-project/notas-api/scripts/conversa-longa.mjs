import { readFileSync } from "node:fs";
import { z } from "zod";

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const configSchema = z.object({
  CHAT_URL: z.url().refine(value => {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.hash;
  }),
  CHAT_USER_ID: z.string().trim().min(1).max(128).refine(value => !value.includes("\0")),
  CHAT_TURNS: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(count.min(1)),
});
const responseSchema = z.object({ conversationId: z.uuid(), metrics: z.object({ promptTokens: count.nullable() }) });
try {
  const config = configSchema.parse(process.env);
  const [mode, argument = "", conversation = ""] = process.argv.slice(2);
  if (mode === "config") { /* Validação antes da primeira requisição. */ }
  else if (mode === "request") {
    const turn = z.string().regex(/^[1-9]\d*$/).parse(argument);
    if (conversation) z.uuid().parse(conversation);
    process.stdout.write(JSON.stringify({ userId: config.CHAT_USER_ID, message: `Turno ${turn}: liste serviços`,
      ...(conversation ? { conversationId: conversation } : {}) }));
  } else if (mode === "response") {
    const result = responseSchema.parse(JSON.parse(readFileSync(0, "utf8")));
    if (argument && argument !== result.conversationId) throw new Error("Conversa divergente.");
    process.stdout.write(`${result.conversationId} ${result.metrics.promptTokens ?? "indisponivel"}\n`);
  } else throw new Error("Modo inválido.");
} catch {
  process.stderr.write("Configuracao ou resposta de chat invalida.\n");
  process.exitCode = 1;
}
