import { z } from "zod";
import { userIdSchema, memoryTextSchema } from "./memory.js";
import { strategyIdSchema } from "./chat-routing.js";

export const conversationIdSchema = z.uuid();
export const conversationInputSchema = z.strictObject({
  message: memoryTextSchema,
  userId: userIdSchema,
  conversationId: conversationIdSchema.optional(),
  strategy: strategyIdSchema.optional(),
  approvalMode: z.literal("required").optional(),
});
export type ChatInput = z.infer<typeof conversationInputSchema>;
export const messageContentSchema = z.string().refine(text => text.trim().length > 0);
export const contextMessageSchema = z.strictObject({
  role: z.enum(["user", "assistant"]), content: messageContentSchema,
});
export type ContextMessage = z.infer<typeof contextMessageSchema>;
export const turnMessagesSchema = z.tuple([
  z.strictObject({ role: z.literal("user"), content: messageContentSchema }),
  z.strictObject({ role: z.literal("assistant"), content: messageContentSchema }),
]);
export type TurnMessages = readonly [
  { readonly role: "user"; readonly content: string },
  { readonly role: "assistant"; readonly content: string },
];
export const conversationSchema = z.object({ id: conversationIdSchema, createdAt: z.iso.datetime() });
export type Conversation = z.infer<typeof conversationSchema>;
export const storedMessageSchema = contextMessageSchema.extend({
  seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  id: conversationIdSchema, conversationId: conversationIdSchema, createdAt: z.iso.datetime(),
});
export type StoredMessage = z.infer<typeof storedMessageSchema>;
export const historyLimitSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export class ConversationNotFoundError extends Error {
  readonly code = "CONVERSATION_NOT_FOUND";
  constructor() { super("Conversa não encontrada."); this.name = "ConversationNotFoundError"; }
}
export class ConversationStorageError extends Error {
  readonly code = "CONVERSATION_STORAGE_ERROR";
  constructor(cause: unknown) {
    super("Não foi possível acessar o histórico da conversa.", { cause });
    this.name = "ConversationStorageError";
  }
}
