import type { OpsSeed } from "./ops.js";

/** Cenário local definido nesta feature; não é cópia de um mock externo ausente. */
export function mercadinhoSeed(): OpsSeed {
  const created_at = "2026-01-01T12:00:00.000Z";
  return {
    services: [
      { id: "checkout", name: "Checkout Mercadinho", tier: "tier1", status: "down" },
      { id: "payments", name: "Pagamentos Mercadinho", tier: "tier1", status: "degraded" },
      { id: "auth", name: "Autenticação Mercadinho", tier: "tier1", status: "degraded" },
      { id: "catalog", name: "Catálogo Mercadinho", tier: "tier2", status: "healthy" },
      { id: "inventory", name: "Estoque Mercadinho", tier: "tier2", status: "healthy" },
    ],
    alerts: [
      { id: "checkout-errors", service_id: "checkout", title: "Erros no checkout", severity: "high", status: "firing", created_at },
      { id: "payments-latency", service_id: "payments", title: "Latência de pagamentos", severity: "medium", status: "firing", created_at },
      { id: "auth-failures", service_id: "auth", title: "Falhas de autenticação", severity: "medium", status: "firing", created_at },
      { id: "catalog-cache", service_id: "catalog", title: "Cache do catálogo recuperado", severity: "low", status: "resolved", created_at },
      { id: "inventory-sync", service_id: "inventory", title: "Sincronização recuperada", severity: "low", status: "resolved", created_at },
      { id: "checkout-timeout", service_id: "checkout", title: "Timeout anterior resolvido", severity: "medium", status: "resolved", created_at },
    ],
    runbooks: [
      { service_id: "checkout", title: "Diagnóstico de checkout", content: "Verificar erros e deploys recentes. Consultar payments e auth. Avaliar rollback com o responsável; confirmar recuperação antes de resolver o incidente." },
      { service_id: "payments", title: "Diagnóstico de pagamentos", content: "Conferir latência, erros e disponibilidade do provedor. Verificar filas e idempotência antes de repetir cobranças. Escalar ao responsável e registrar a mitigação." },
      { service_id: "auth", title: "Diagnóstico de autenticação", content: "Conferir erros, expiração de tokens e disponibilidade do serviço. Não registrar credenciais. Avaliar deploy recente e confirmar recuperação com o responsável." },
    ],
  };
}
