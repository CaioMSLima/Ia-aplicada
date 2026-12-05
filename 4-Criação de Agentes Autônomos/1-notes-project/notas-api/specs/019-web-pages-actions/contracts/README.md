# Contratos 019 — Build e deploy Pages

Referências: [plano](../plan.md), [dados](../data-model.md), [pesquisa](../research.md), [roteiro](../quickstart.md).

Estado: contratos implementados e validados localmente; configuração remota/destino e deploy ainda pendentes. Nenhum endpoint HTTP novo ou alteração de /chat, /approvals ou /requests.

## Workflow

Entradas: push em main ou workflow_dispatch na mesma branch; checkout da revisão github.sha. Sem parâmetros livres para selecionar artefato, branch de deploy, script ou URL de API. Execução manual em outra branch não publica. Nenhum evento de pull request publica neste workflow.

Build: contents: read e pages: read; Node 22; instalação pelo lockfile web; testes; metadados Pages com enablement false; base aprovada; typecheck e build; validação da distribuição e smoke; upload do artefato github-pages. Saídas necessárias para rastreio: revisão, base utilizada e identificação do artefato do próprio run.

Deploy: needs build; ambiente github-pages; permissions contents: read, pages: write, id-token: write; apenas branch autorizada; após espera no ambiente, revisão do run comparada ao HEAD remoto; deploy-pages com artifact_name github-pages e URL do ambiente steps.deployment.outputs.page_url. Grupo de concorrência global exclusivo do site. Não usar continue-on-error nas etapas que protegem publicação.

configure-pages usa GITHUB_TOKEN padrão, sem habilitação automática de serviço ou PAT. Seu base_path pode ser vazio na raiz: normalizar vazio para / e /notas-api para /notas-api/. O valor precisa corresponder ao destino que será aprovado em Q-1; metadados não autorizam mudar o destino silenciosamente.

A variável pública de repositório PAGES_BASE_PATH registra esse destino aprovado; é obrigatória no workflow. Ela não é URL de API nem segredo. Sem valor ou com divergência dos metadados, o script de fronteira falha antes de instalar/buildar/publicar. A fixture /notas-api/ dos testes não configura essa variável remota nem responde Q-1.

## Artefato

Origem única web/dist, index.html na raiz do artefato, assets referenciados pelo subcaminho aprovado. Entradas relativas dos assets devem resolver para arquivos dentro de dist, sem traversal ou symlinks. O teste deve falhar se o build referencia /opspilot/ ao validar uma publicação em /notas-api/.

Não incluir .env, SQLite, logs de trabalho, código de backend ou node_modules. Validar nomes/caminhos sem ler arquivos de ambiente. Não basta ter index.html: script e CSS locais referenciados também devem existir e ser servidos sob a base escolhida.

## API e navegador

Base pública e apiBase são independentes. No host github.io, própria origem como API não envia POST /chat: mostrar orientação e manter engrenagem acessível. API HTTP nesse contexto orienta HTTPS. API HTTPS externa validada mantém requests e aprovação atuais. Regressão deve verificar que ambiente local preserva HTTP e preferências existentes. Não criar proxy Pages, endpoint de runtime ou chave embutida.

CORS da API deve permitir a origem da página sem caminho. Para domínio padrão do proprietário atual: https://caiomslima.github.io. A disponibilidade dessa API e o seu certificado são pré-requisitos operacionais externos.

## Falhas observáveis

| Condição | Resultado exigido |
| --- | --- |
| Branch não autorizada | Deploy skipped, sem permissões usadas para publicar |
| Testes/typecheck/build falham | Run falha antes do upload/deploy |
| Pages não habilitado ou metadados indisponíveis | Falha com orientação para Settings/Pages; não auto-habilitar |
| Base diferente da aprovada ou asset ausente | Falha de validação antes do upload |
| Artefato ausente ou upload falha | Deploy não executa |
| HEAD remoto diferente da revisão | Deploy skipped com motivo; não apresentar site como atualizado |
| Consulta de HEAD falha | Deploy falha fechado |
| Permissão ou ambiente bloqueia | Estado de falha/espera real do Actions; não contornar proteção |
| Deploy Pages falha | Não produzir anúncio de sucesso; consultar logs e site anterior |
| API não configurada ou HTTP no host Pages | UI orienta configuração antes de enviar; entrega estática pode estar saudável |
| API HTTPS sem CORS/conexão | Diagnóstico existente da UI e README; sem repetir mutações automaticamente |

Os estados acima não criam códigos HTTP de negócio. Evidência de sucesso remoto exige run e page_url observados, além do smoke do site; build local não é deploy.
