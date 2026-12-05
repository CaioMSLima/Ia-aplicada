# Checklist — ContextBuilder

Referências: [spec](../spec.md), [plano](../plan.md), [tarefas](../tasks.md), [constituição](../../constitution.md).

- [x] Memória do projeto, estratégias e medição de contexto atuais consultadas.
- [x] Caminho normalizado para src/context/context-builder.ts.
- [x] 27 requisitos e 10 critérios de aceite definidos.
- [x] Todas as estratégias de resposta incluídas sem montagem alternativa de prompt.
- [x] Sistema e mensagem atual intocáveis e atual única.
- [x] Defaults 200/1200/300 por seção e configuração validada.
- [x] Método estimado e custo dos wrappers explicitados.
- [x] Histórico remove mensagens antigas inteiras; memórias removem menor score.
- [x] Resumo remove tópicos finais sem recompressão ou alteração de persistência.
- [x] Ferramentas/protocolo e workflows auxiliares preservados.
- [x] Métricas pós-poda e diferença entre chamada e turno explicitadas.
- [x] Tetos baixos/zero, imutabilidade, empate e várias rodadas previstos em testes fake.
- [ ] Revisão humana da especificação.
- [x] Planejamento e documentos complementares: [plano](../plan.md), [pesquisa](../research.md), [dados](../data-model.md), [contratos](../contracts/README.md) e [guia](../quickstart.md).
- [x] Preparação única, contrato interno obrigatório e trilha de ferramentas separados no plano.
- [x] Precedência, parser, desempate, unidade de resumo e contextPruning definidos.
- [x] Matriz de validação ligada aos 10 critérios de aceite, executada conforme [evidências](../validation.md).
- [ ] Revisão humana do planejamento.
- [x] Definição e execução das tarefas pelo pedido explícito /speckit.implement.
- [ ] Revisão humana das tarefas.
- [x] Implementação, 258 testes e typecheck Node 22.
- [x] Exemplos 008 e 013 executados offline; documentação atualizada.
- [ ] Revisão humana final.

Verificações documentais e testes não são aprovação humana. Implementação altera aplicação/testes/documentação; sem dependência nova ou migração de dados. Ver [evidências](../validation.md).
