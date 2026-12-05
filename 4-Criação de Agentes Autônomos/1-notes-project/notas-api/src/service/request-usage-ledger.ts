import { addCount, addUsd, emptyUsage, projectUsage, returnedUsage, type AttemptUsage, type RequestUsage, type ReturnedUsage } from "../domain/request-usage.js";

export interface UsageAttempt {
  response(payload: unknown): void;
  fallback(usage: ReturnedUsage | undefined): void;
  close(): void;
}
export interface UsageAccounting {
  trust(): void;
  incomplete(): void;
  scope(): () => void;
  attempt(model?: string): UsageAttempt;
}
/** One ledger per request. No payloads or per-attempt identities survive sealing. */
export class RequestUsageLedger implements UsageAccounting {
  private trusted = false;
  private broken = false;
  private scopes = 0;
  private sealed?: RequestUsage;
  private readonly entries: AttemptUsage[] = [];
  trust(): void { if (!this.sealed) this.trusted = true; }
  incomplete(): void { if (!this.sealed) this.broken = true; }
  scope(): () => void {
    if (this.sealed) return () => {};
    this.scopes++;
    let closed = false;
    return () => { if (!closed && !this.sealed) { closed = true; this.scopes--; } };
  }
  attempt(model?: string): UsageAttempt {
    if (this.sealed) return { response() {}, fallback() {}, close() {} };
    const entry = projectUsage(undefined, model);
    this.entries.push(entry);
    let observed = false, closed = false;
    return {
      response: payload => {
        if (this.sealed || observed || closed) return;
        observed = true;
        Object.assign(entry, projectUsage(payload, model));
      },
      fallback: usage => {
        if (!this.sealed && !observed && !closed) { observed = true; Object.assign(entry, returnedUsage(usage, model)); }
      },
      close: () => { closed = true; },
    };
  }
  seal(): RequestUsage {
    if (this.sealed) return structuredClone(this.sealed);
    const result = emptyUsage();
    result.scopeComplete = this.trusted && !this.broken && this.scopes === 0;
    result.attempts = this.entries.length;
    for (const entry of this.entries) {
      for (const key of ["prompt", "completion", "total"] as const) {
        const component = result.tokens[key], value = entry[key];
        if (value === null) component.unknownAttempts++;
        else {
          try { component.knownSum = addCount(component.knownSum, value); }
          catch { component.unknownAttempts++; }
        }
      }
      if (entry.cost === null) result.cost.unknownAttempts++;
      else {
        try { result.cost.knownSum = addUsd(result.cost.knownSum, entry.cost); }
        catch { result.cost.unknownAttempts++; }
      }
    }
    this.sealed = result;
    this.entries.length = 0;
    return structuredClone(result);
  }
}
