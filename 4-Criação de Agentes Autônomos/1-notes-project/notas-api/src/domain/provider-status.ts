import { z } from "zod";

export const providerStatusInputSchema = z.strictObject({
  provider: z.enum(["github", "cloudflare"]).default("github")
    .describe("Provedor externo a consultar: github ou cloudflare. Se omitido, usa github."),
});

// As APIs públicas incluem outros campos, como page; só selecionamos status.
export const providerStatusResponseSchema = z.object({
  status: z.object({
    indicator: z.string().trim().min(1),
    description: z.string().trim().min(1),
  }),
});

export type Provider = z.infer<typeof providerStatusInputSchema>["provider"];
export type ProviderStatus = z.infer<typeof providerStatusResponseSchema>["status"];
