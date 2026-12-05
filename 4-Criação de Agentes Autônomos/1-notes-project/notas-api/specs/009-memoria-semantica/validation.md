# Evidências — Memória semântica

Data: 2026-10-27. Revisão humana pendente.

## Ambiente e dependências

Windows x64; Node 22.20.0 portátil, verificado contra SHA256 oficial de win-x64/node.exe. O Node padrão do terminal era 24.16.0; a validação final usa Node 22. Nenhum arquivo .env foi lido. Dados de teste usam :memory: ou arquivos temporários próprios.

Instalado @huggingface/transformers 4.3.2 com lockfile. npm informou zero vulnerabilidades na instalação. O import do pacote e a inferência CPU nativa funcionaram; não foi necessário liberar scripts adicionais de instalação. Pesos públicos foram baixados para cache local ignorado pelo Git.

## Verificações executadas

| Verificação | Resultado |
| --- | --- |
| npm run typecheck sob Node 22 | Passou |
| Checagem estática dos dois scripts com tsc --ignoreConfig, strict e NodeNext | Passou |
| npm test -- --test-reporter=spec sob Node 22 | 173 testes, 173 passaram, zero falhas/cancelados/skips |
| Exemplo da feature 008 via node --import tsx | Passou após incluir recalledMemories vazio |
| scripts/prepare-memory-model.ts | Cache preparado com modelo real |
| scripts/semantic-memory-check.ts via Node 22 | Passou offline, inclusive limite real de tokens |
| Testes de Store adicionais | Rollback, metadata ausente e erro de inferência passaram |
| git diff --check dos arquivos rastreados alterados nesta feature | Sem erro de whitespace |

Uma tentativa de regressão com limite artificial de 30 s por arquivo interrompeu testes de integração antigos que precisaram de mais tempo. A execução final usou o limite padrão, levou aproximadamente 35 s e passou. Uma tentativa inicial de invocar tsc.cmd por caminho com barras dentro de cmd falhou; a invocação PowerShell foi corrigida, com --ignoreConfig exigido pelo TypeScript 7 para arquivos explícitos. O typecheck principal já havia passado.

O diff global também aponta linha em branco no fim do exemplo da feature 002, arquivo com mudanças anteriores/externas a esta feature. Esse conteúdo foi preservado.

## Aceite semântico real (CA-11)

Modelo: Xenova/all-MiniLM-L6-v2.
Revisão: 751bff37182d3f1213fa05d7196b954e230abad9.
Pacote: @huggingface/transformers 4.3.2.
Configuração: cpu, fp32, mean pooling, normalize true, 384 dimensões.

- Fato registrado por remember: I enjoy jogging.
- Consulta via recall: Running makes me happy.
- Interseção de tokens lexicais normalizados: vazia.
- Score observado: **0.6627464558285222**.
- Resultado: ID registrado presente no top-3, acima de 0.3.
- Rede: local_files_only true na checagem, após preparo explícito.
- Limite: texto de 510 tokens lexicais + especiais aceito; 511 + especiais recusado com mensagem de 512 tokens, sem ultrapassar o limite textual de 2000 caracteres.

A fixture e os asserts estão no [script real](../../scripts/semantic-memory-check.ts). Fake não foi usado nessa evidência. Os testes HTTP/LLM usam cliente fake e não comprovam qualidade de respostas de um provedor real.

## Cobertura e limites

Domínio/codec, singleton/retry/cancelamento, dedup concorrente entre conexões, persistência, isolamento de usuário, forget, fingerprint/corrupção/rollback, prompt separado, autorização somente pela mensagem atual, métricas e cancelamento do turno estão cobertos.

O recall segue filtro >= 0.3 antes de top-3, conforme spec/plano. A referência enviada na implementação usava > 0.3 após slice; a escolha preserva o contrato acordado. Os vetores são normalizados pelo modelo e validados ao armazenar/ler, sem normalização silenciosa de dados corrompidos.

Não foi feito teste pago com provedor LLM externo. userId não autentica; conversas legadas continuam sem associação de proprietário. Não há aprendizado automático nem endpoints extras de memória. Qualidade em português não é garantida pelo único caso semântico em inglês. Revisões humanas não foram marcadas automaticamente.
