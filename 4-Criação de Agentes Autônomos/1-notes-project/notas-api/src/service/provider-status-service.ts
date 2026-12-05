import { providerStatusInputSchema, providerStatusResponseSchema,
  type Provider, type ProviderStatus } from "../domain/provider-status.js";

export type ProviderFetch = (url: string, init: RequestInit) => Promise<Response>;
export const PROVIDER_ENDPOINTS: Readonly<Record<Provider, string>> = Object.freeze({
  github: "https://www.githubstatus.com/api/v2/status.json",
  cloudflare: "https://www.cloudflarestatus.com/api/v2/status.json",
});

type Failure = { ok: false; kind: "timeout" | "network" | "http" | "invalid"; retry: boolean; status?: number };
type Attempt = { ok: true; value: ProviderStatus } | Failure;

function timedOut(error: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (error instanceof Error && error.name === "TimeoutError");
}

function line(value: string): string {
  return value.replace(/[\s\u0000-\u001f\u007f]+/gu, " ").trim();
}

function discard(response: Response): void {
  // Liberação não pode bloquear o próximo retry nem produzir rejeição solta.
  try { void response.body?.cancel().catch(() => {}); } catch { /* Melhor esforço. */ }
}

export class ProviderStatusService {
  constructor(private readonly fetchProvider: ProviderFetch = (url, init) => globalThis.fetch(url, init)) {}

  /** Erro também é resultado da tool: esta fronteira nunca rejeita. */
  async check(input: unknown = {}, signal?: AbortSignal): Promise<string> {
    let provider: Provider | undefined;
    try {
      const parsed = providerStatusInputSchema.safeParse(input);
      if (!parsed.success) return "status do provedor: entrada inválida; use provider github ou cloudflare.";
      provider = parsed.data.provider;
      for (let count = 1; count <= 3; count++) {
        if (signal?.aborted) return this.unavailable(provider, "consulta cancelada");
        const result = await this.attempt(provider, signal);
        if (signal?.aborted) return this.unavailable(provider, "consulta cancelada");
        if (result.ok) return `${provider} está ${line(result.value.indicator)} - ${line(result.value.description)}`;
        if (!result.retry || count === 3) return this.failure(provider, result, count);
      }
    } catch {
      // Inclui erros inesperados de validação, sinal, fetch falso ou formatação.
      return this.unavailable(provider ?? "provedor", "erro inesperado");
    }
    return this.unavailable(provider ?? "provedor", "consulta não concluída");
  }

  private async attempt(provider: Provider, external?: AbortSignal): Promise<Attempt> {
    const timeout = AbortSignal.timeout(6000);
    const signal = external ? AbortSignal.any([timeout, external]) : timeout;
    let response: Response;
    try {
      response = await this.fetchProvider(PROVIDER_ENDPOINTS[provider], {
        method: "GET", signal, redirect: "manual",
        headers: { Accept: "application/json", "User-Agent": "OpsPilot/1.0" },
      });
    } catch (error) {
      return { ok: false, kind: timedOut(error, signal) ? "timeout" : "network", retry: true };
    }
    if (signal.aborted) {
      discard(response);
      return { ok: false, kind: "timeout", retry: true };
    }
    if (!response.ok) {
      discard(response);
      return { ok: false, kind: "http", status: response.status,
        retry: response.status >= 500 && response.status <= 599 };
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch (error) {
      if (timedOut(error, signal)) return { ok: false, kind: "timeout", retry: true };
      if (error instanceof SyntaxError) return { ok: false, kind: "invalid", retry: false };
      return { ok: false, kind: "network", retry: true };
    }
    if (signal.aborted) return { ok: false, kind: "timeout", retry: true };
    const parsed = providerStatusResponseSchema.safeParse(payload);
    return parsed.success ? { ok: true, value: parsed.data.status } : { ok: false, kind: "invalid", retry: false };
  }

  private failure(provider: Provider, result: Failure, count: number): string {
    if (result.kind === "invalid") return this.unavailable(provider, "resposta inválida do provedor");
    const category = result.kind === "timeout" ? "timeout" : result.kind === "network" ? "falha de rede" : `HTTP ${result.status}`;
    return this.unavailable(provider, `${category}; ${count} ${count === 1 ? "tentativa" : "tentativas"}`);
  }

  private unavailable(provider: string, reason: string): string {
    return `Não consegui consultar o status de ${provider} (${reason}). Continue o diagnóstico com os alertas disponíveis e informe ao plantonista a limitação da consulta.`;
  }
}

/** Fachada compatível com a referência, compartilhando a política da tool. */
export function fetchProviderStatus(provider: Provider = "github", doFetch?: ProviderFetch): Promise<string> {
  return new ProviderStatusService(doFetch).check({ provider });
}
