# Checklist — Memória semântica

Referências: [spec](../spec.md), [plano](../plan.md), [tarefas](../tasks.md), [constituição](../../constitution.md).

- [x] Pasta 009 vazia existente inspecionada e reutilizada sem sobrescrever progresso.
- [x] Nomes digitados normalizados e caminhos solicitados registrados.
- [x] Histórias e 26 requisitos com 12 critérios de aceite definidos.
- [x] remember com dedup > 0.92; igualdade não deduplica.
- [x] recall por produto escalar, filtro >= 0.3 antes do top-3 e desempate definidos.
- [x] forget por id/userId, repetição e isolamento de memórias contemplados.
- [x] Tabela com cinco colunas e BLOB Float32 de 384 dimensões especificada.
- [x] Pooling mean/normalize true e singleton lazy concorrente com recuperação de falha exigidos.
- [x] Download inicial distinguido de inferência local sem API paga.
- [x] userId obrigatório e impacto no contrato anterior explícitos.
- [x] Fatos no prompt separados da mensagem original e da autorização de mutação.
- [x] recalledMemories separado de historyMessages e persistência original preservada.
- [x] Fake determinístico distinguido de teste real sem sobreposição lexical.
- [x] Limites de identidade, histórico antigo e esquecimento explicitados.
- [x] Context7 e ficha oficial do modelo consultados sem afirmar execução.
- [ ] Revisão humana da especificação.
- [x] Planejamento, pesquisa, modelo de dados, contratos e guia preparados.
- [x] Versão/revisão fixadas; compatibilidade nativa em Node 22 explicitamente pendente.
- [x] Float32 little-endian, metadados do espaço vetorial e deduplicação transacional definidos.
- [x] Testes rápidos e aceite semântico real separados, sem alegar execução.
- [ ] Revisão humana do planejamento.
- [x] 31 tarefas definidas com dependências e rastreabilidade dos 12 critérios de aceite.
- [ ] Revisão humana das tarefas.
- [x] Implementação e regressão em Node 22: 173 testes e typecheck passaram.
- [x] Teste real de recall offline sem palavras comuns: score 0.6627464558285222.
- [ ] Revisão humana final.

A execução técnica está registrada nas [evidências](../validation.md). Ela não representa revisão humana. Dependência instalada, cache preparado e código implementado após /speckit.implement; bancos de teste isolados.
