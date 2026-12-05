# Pesquisa 019 — Publicação Pages

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

## Pesquisa nova em 2026-11-06

Context7 consultado com resolve-library-id e query-docs: /vitejs/vite e /websites/github_en_pages. Fontes primárias conferidas também na web. Essa pesquisa complementa a consulta da especificação; não representa prova de configuração do repositório remoto.

| Tema | Resultado e fonte |
| --- | --- |
| Build por subcaminho | Vite reescreve assets pela opção base e permite sobrescrita CLI. Usar --base no build e preview Pages preserva a configuração local. [Build](https://vite.dev/guide/build.html#public-base-path), [CLI](https://vite.dev/guide/cli.html), [deploy estático](https://vite.dev/guide/static-deploy.html#github-pages) |
| Pages Actions | Upload e deploy oficiais, needs entre jobs, permissões pages/id-token write e ambiente. [GitHub Docs](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) |
| Metadados | configure-pages@v5 retorna base_path, base_url, origin e host; enablement default false. Preferir metadados reais a inferência apenas pelo nome. [Contrato oficial da action](https://github.com/actions/configure-pages/blob/v5/action.yml) |
| Artefato | upload-pages-artifact@v4 usa nome github-pages e exige path; deploy-pages@v4 aceita artifact_name e retorna page_url. [Upload](https://github.com/actions/upload-pages-artifact/blob/v4/action.yml), [deploy](https://github.com/actions/deploy-pages/blob/v4/action.yml) |
| Toolchain | Checkout e setup-node têm versões v6 disponíveis; docs atuais de setup-node também apresentam v7. Baseline v6 é escolha conservadora para revisão, não alegação de latest. Runtime da action não determina Node da aplicação. [Checkout](https://github.com/actions/checkout), [setup-node](https://github.com/actions/setup-node) |
| Concorrência | Grupo serializa execuções, mas ordem de commits não é garantida. cancel-in-progress false protege publicação ativa; verificação adicional de HEAD impede rerun antigo. [GitHub Docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) |

## Alternativas consideradas

1. Trocar permanentemente base por /notas-api/: rejeitada como default porque mudaria o desenvolvimento e os testes de /opspilot/ sem necessidade.
2. CLI --base somente no build Pages: recomendada, condicionada ao destino aprovado; não exige ler arquivos de ambiente nem remodelar Vite.
3. Branch gh-pages ou pacote gh-pages: rejeitada, pois o pedido exige upload-pages-artifact/deploy-pages.
4. Upload da raiz: rejeitado, pois publica dados e código além da distribuição.
5. cancel-in-progress true no deploy: não adotado para evitar interromper publicação ativa. Serializar sem checar revisão também é insuficiente para reruns e ordenação variável.
6. Configurar URL de API fixa no bundle: rejeitado; mantém-se engrenagem e ausência de segredos no cliente. A origem do site é inadequada como API no Pages.

## Evidências locais e pendências

web/package-lock.json existe; build chama typecheck e vite build; scripts npm usados no plano foram conferidos. envDir está false. Testes E2E atuais fixam /opspilot/ e inicializam API local de teste, portanto não são um smoke isolado do artefato Pages.

Branch atual main e origin/HEAD local apontando origin/main; ponteiros locais podem estar desatualizados. GitHub CLI indisponível, configurações remotas não consultadas. Nenhum .env lido.

Q-1 continua em aberto e ações administrativas de Pages exigem conferência. Resolver SHAs das versions propostas e verificar inputs no momento da implementação. Um domínio customizado, destino diferente ou mudança de branch requer revisão dos contratos e comandos documentais.


## Implementação autorizada — 2026-11-06

/speckit.implement autorizou trabalho técnico e validação local. Sem resposta a Q-1, implementada variável pública obrigatória PAGES_BASE_PATH validada contra metadados configure-pages; nenhum destino escolhido silenciosamente. Build recebeu pages: read para consulta, mantendo escrita/OIDC somente no deploy.

Branch remota main confirmada via git ls-remote --symref origin HEAD. API pública retornou 404; configuração Pages/proteções permanece desconhecida. SHAs de todas as actions resolvidos em fontes oficiais e fixados; tabela e resultados em [evidências](./validation.md). Context7 Playwright consultado para harness separado/interceptação de rede; nenhuma dependência nova. actionlint oficial com checksum passou. Node 22.20.0 oficial com checksum validou instalação isolada, testes, build e smoke. Dependências ausentes do checkout foram restauradas após npm ci encontrar binding em uso; build local e E2E passaram, sem encerrar o servidor de trabalho.
