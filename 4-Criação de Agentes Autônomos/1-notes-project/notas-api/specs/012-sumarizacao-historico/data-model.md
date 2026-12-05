# Modelo de dados — Sumarização

Status: implementado e validado em bancos isolados; revisão humana pendente.
Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

## Tabela aditiva

SQL documental:

~~~sql
CREATE TABLE IF NOT EXISTS conversation_summaries (
  conversation_id TEXT PRIMARY KEY NOT NULL
    REFERENCES conversations(id)
    CHECK(length(trim(conversation_id)) > 0),
  summary TEXT NOT NULL CHECK(length(trim(summary)) BETWEEN 1 AND 600),
  through_seq INTEGER NOT NULL REFERENCES messages(seq)
    CHECK(typeof(through_seq) = 'integer' AND through_seq > 0),
  revision INTEGER NOT NULL
    CHECK(typeof(revision) = 'integer' AND revision > 0),
  updated_at TEXT NOT NULL CHECK(length(trim(updated_at)) > 0)
);
~~~

Aplicação valida UUID, ISO UTC, inteiro seguro e limites em unidades UTF-16. SQLite length e comprimento JavaScript não são idênticos para Unicode; domínio aplica a restrição mais estrita definida. Habilitar foreign_keys como na Store atual.

A FK isolada through_seq não prova que a mensagem pertence a conversation_id: o commit transacional DEVE conferir essa associação e o conjunto coberto. Não aceitar valor de cursor fornecido pela borda HTTP/modelo.

Não adicionar coluna/tabela de eventos, jobs ou cooldown persistido. Messages e tabelas anteriores permanecem intactas. A primary key atende consulta por conversa; nenhum índice extra é necessário nesta escala.

## Tipos e snapshot

ConversationSummary:
- conversationId: UUID.
- summary: texto validado sem NUL, 1–600 unidades UTF-16 após trim, sem segredo reconhecido.
- throughSeq: seq real da última linha incluída, inteiro seguro positivo.
- revision: inteiro positivo, 1 na primeira gravação, incremento de 1 por CAS confirmado.
- updatedAt: instante ISO UTC.

SummarySnapshot:
- conversationId.
- summary: ConversationSummary|null.
- recent: últimas 8 StoredMessage em ordem ascendente.
- eligible: StoredMessage anteriores à menor seq de recent e posteriores à cobertura.
- eligibleCount: número real de linhas, não diferença de seq.
- complete: false se leitura limitada não contiver o conjunto completo; nesse caso commit proibido.
- fingerprint do conjunto completo para validação dentro da transação de commit (detalhe interno, não dado de usuário).

O snapshot só inclui mensagens confirmadas. Dados capturados durante geração do próximo turno não entram na manutenção corrente.

## Transições

Ausente + 0–7 elegíveis → nenhuma escrita.
Ausente + >=8 elegíveis + resultado válido → revisão 1.
Revisão n + 0–7 elegíveis → reutiliza texto/data/marcador literalmente.
Revisão n + >=8 novas elegíveis + CAS válido → revisão n+1.
Falha/abort/conflict/incomplete → não altera revisão/texto/cursor.
Falha de geração posterior → resumo confirmado permanece.

Após commit, throughSeq deve aumentar e apontar a última mensagem efetivamente incluída, mesmo que um segredo daquela mensagem tenha sido redigido antes do envio. O marcador sinaliza processamento da linha com omissão explícita; não afirma preservação do valor secreto.

## Exemplo com sequências intercaladas

A conversa A pode ter seq 1,2,9,10,... porque B usou 3–8. Para decidir se há oito elegíveis, contar as linhas selecionadas de A. Não usar windowStartSeq - throughSeq.

Concorrência relê versão e intervalo em BEGIN IMMEDIATE, sem await. Outro processo que já avançou o cursor vence; resultado antigo não substitui linha nova. Reabertura conserva o mesmo estado.

## Estado não persistido

Trabalho ativo: namespace/conversa, snapshot, consumidores, controller, resultado parcial e contagens.
Cooldown: chave, próximo instante permitido e recência; até 256 chaves inativas.
Esses estados não contêm payload em diagnósticos nem sobrevivem a queda do processo.
