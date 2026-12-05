/** Codec exclusivo do SQLite v1; os contratos públicos usam low/medium/high. */
const stored = { high: "sev1", medium: "sev2", low: "sev3" } as const;
const publicValues = { sev1: "high", sev2: "medium", sev3: "low" } as const;
export function encodeSeverity(value: "low" | "medium" | "high"): string { return stored[value]; }
export function decodeSeverity(value: unknown): unknown {
  return typeof value === "string" && Object.hasOwn(publicValues,value) ? publicValues[value as keyof typeof publicValues] : value;
}
/** Project a stored row without changing historical titles/messages. */
export function decodeSeverityRow(row: Record<string,unknown>): Record<string,unknown> {
  return { ...row, severity: decodeSeverity(row.severity) };
}
export function mapApprovalSeverities(input: unknown, direction: "encode" | "decode"): unknown {
  if(Array.isArray(input))return input.map(v=>mapApprovalSeverities(v,direction));
  if(!input || typeof input!=="object")return input;
  return Object.fromEntries(Object.entries(input).map(([key,value])=>[
    key, key==="severity" ? direction==="decode" ? decodeSeverity(value) : stored[value as keyof typeof stored] ?? value
      : mapApprovalSeverities(value,direction),
  ]));
}
/** Keep the CHECK schema of stored approvals compatible with existing databases. */
export function storedSeverityJsonSchema(input: unknown): unknown {
  if(Array.isArray(input))return input.map(storedSeverityJsonSchema);
  if(!input || typeof input!=="object")return input;
  return Object.fromEntries(Object.entries(input).map(([key,value])=>[
    key,key==="enum" && Array.isArray(value) && value.length===3 && value.every(v=>typeof v==="string"&&Object.hasOwn(stored,v))
      ? value.map(v=>stored[v as keyof typeof stored]) : storedSeverityJsonSchema(value),
  ]));
}
