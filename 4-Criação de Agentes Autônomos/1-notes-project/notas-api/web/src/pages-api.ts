import { apiBaseSchema } from "./settings";

/** Pages is static hosting; its origin cannot answer operational API calls. */
export function pagesApiError(pageOrigin: string, apiBase: string): string | undefined {
  const page = new URL(pageOrigin);
  if (!page.hostname.endsWith(".github.io") && page.hostname !== "github.io") return;
  const parsed = apiBaseSchema.safeParse(apiBase);
  if (!parsed.success) return "Configure uma URL válida da API na engrenagem.";
  const api = new URL(parsed.data);
  if (api.origin === page.origin) return "Configure a URL HTTPS da API na engrenagem. O GitHub Pages hospeda apenas a interface.";
  if (api.protocol !== "https:") return "Configure uma API HTTPS na engrenagem para usar a interface publicada no GitHub Pages.";
}
