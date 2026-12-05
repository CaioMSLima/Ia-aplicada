import { canonicalSeverity } from "../domain/severity-alias.js";
export type MutationAuthorization =
  | { kind: "none" }
  | { kind: "open"; serviceId: string; severity: string }
  | { kind: "resolve"; incidentId: string; summary?: string };

/** Gramática conservadora: contexto histórico e saída do modelo nunca autorizam escrita. */
export function authorizeMutation(message: string, serviceIds: readonly string[]): MutationAuthorization {
  const text = message.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
  if (/[?"'`“”‘’]/u.test(text) || /\b(nao|nunca|sem|evite|talvez|se|caso)\b/.test(text)) return { kind: "none" };
  const command = text.replace(/^me chame de [a-z -]+ e (?=(?:abra|crie)\b)/, "").replace(/^por favor,?\s+/, "");
  const open = command.match(/^(?:(?:quero|preciso|solicito) (?:que )?|gostaria (?:que |de ))?(?:abra|abrir|crie|criar) (?:um )?incidente (?:de (?:gravidade|severidade) )?(low|medium|mediu|medio|media|high|baixo|baixa|alto|alta) (?:do|de|no|na|para o|para a|para) ([a-z0-9_-]+)(?: sobre (.+?))?[.!]?$/);
  if (open && serviceIds.includes(open[2])) {
    const subject = open[3] ?? "";
    // A subject describes the one incident; it cannot introduce another operation or target.
    const words = new Set(subject.split(/[^a-z0-9_-]+/));
    const anotherService = serviceIds.some(id => id !== open[2] && words.has(id));
    const anotherOperation = /\b(?:abra|abrir|crie|criar|resolva|resolver|liste|listar|mostre|mostrar|consulte|consultar)\b/.test(subject);
    const anotherSeverity = /\b(?:low|medium|mediu|medio|media|high|baixo|baixa|alto|alta|critical|sev\d+)\b/.test(subject);
    if (!anotherService && !anotherOperation && !anotherSeverity) return { kind: "open", serviceId: open[2], severity: canonicalSeverity(open[1]) };
  }
  const resolve = command.match(/^(?:resolva|resolver) (?:o |um )?incidente ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?: resumo:\s*(.+))?$/);
  if (resolve) {
    const originalSummary = message.match(/resumo:\s*(.+)$/i)?.[1];
    return { kind: "resolve", incidentId: resolve[1], summary: originalSummary };
  }
  return { kind: "none" };
}
export function permitsMutation(auth: MutationAuthorization, name: string, args: Record<string, unknown>): boolean {
  if (name === "open_incident") return auth.kind === "open" && args.service_id === auth.serviceId && args.severity === auth.severity;
  if (name === "resolve_incident") return auth.kind === "resolve" && args.id === auth.incidentId &&
    (auth.summary === undefined || args.summary === auth.summary);
  return false;
}
