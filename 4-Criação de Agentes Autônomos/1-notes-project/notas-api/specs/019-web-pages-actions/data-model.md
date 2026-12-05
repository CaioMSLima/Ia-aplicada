# Modelo de dados 019 — Entrega estática

Referências: [plano](./plan.md), [contratos](./contracts/README.md), [spec](./spec.md).

Não existe tabela, migração, entidade de negócio ou schema HTTP novo. Os registros a seguir descrevem dados do workflow implementado localmente; não são objetos persistidos na aplicação. O deploy remoto permanece pendente.

| Conceito | Campos | Validação e relação |
| --- | --- | --- |
| Execução | eventName, ref, sha, runId, runAttempt | Evento push ou workflow_dispatch, ref exata refs/heads/main, SHA do checkout igual à revisão do run. Ref diferente não publica |
| Destino Pages | base_path, base_url, origin, host | Saídas oficiais configure-pages; normalizar base_path para / ou /segmentos/. Rejeitar URL completa, query, fragmento, traversal e divergência do destino aprovado antes de build |
| Destino aprovado | PAGES_BASE_PATH | Variável pública de repositório obrigatória no workflow; caminho normalizado deve coincidir com base_path; não define API nem representa escolha automática de Q-1 |
| Build | sha, nodeVersion, basePath, distPath | Node 22.20+ família 22, diretório web/dist, base aprovada; build/testes bem-sucedidos |
| Artefato | name, artifactId, runId, sha | Nome github-pages, produzido no run atual a partir de web/dist; não recuperar artefato de outro run |
| Elegibilidade | ref, sha, branchHead, decision | eligible somente se ref autorizada e sha igual ao HEAD consultado imediatamente antes do deploy. Divergência → skipped; erro de consulta → failed |
| Publicação | environment, artifactName, pageUrl, status | github-pages; depende do build, grupo exclusivo; URL só é evidência de publicação se deploy-pages concluir |
| Configuração da UI | settings.version, apiBase, theme | Reutiliza settingsSchema/apiBaseSchema existentes. No host github.io, mesma origem estática ou HTTP não habilitam envio; operador configura API HTTPS externa |

## Estados propostos

Workflow: queued → validating → building → uploaded → waiting-for-deploy → checking-revision → deploying → succeeded. Falha de qualquer etapa → failed; cancelamento → cancelled; branch/revisão inelegível → skipped. Esses são estados documentais, não novo enum da API. As saídas reais do Actions são a fonte da evidência operacional.

A publicação mantém vínculo ao artefato e à revisão do mesmo run. A comparação HEAD é refeita no job deploy após as regras de ambiente, para não usar resultado antigo de antes da espera por revisão humana.

## Fronteiras e schemas

GitHub valida o schema do YAML. URLs e caminhos de build são validados em código de fronteira do workflow/validador de artefato; não exigem Zod no backend. A UI já valida URL com Zod; a nova regra pura recebe URL validada e contexto do host e retorna permissão/motivo, sem I/O.

Não persistir PAT, token OIDC, token de aprovação do chat ou chave do modelo no build, logs ou artefato. Preferências locais da interface continuam com o contrato versionado existente e não são migradas por esta feature.
