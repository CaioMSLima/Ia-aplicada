/** Normalização de escrita do chat; ferramentas usam low, medium e high. */
export function canonicalSeverity(value: string): string {
  const normalized = value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
  switch (normalized) {
    case "baixo": case "baixa": return "low";
    case "mediu": case "medio": case "media": return "medium";
    case "alto": case "alta": return "high";
    default: return normalized;
  }
}
