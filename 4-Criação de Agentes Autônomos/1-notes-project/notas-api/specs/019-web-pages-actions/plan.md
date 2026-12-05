# Plano 019 — GitHub Pages via Actions

Data: 2026-11-06. Estado: plano técnico produzido por `/speckit.plan`, seguido de implementação local autorizada por `/speckit.implement`. Workflow e testes implementados; publicação remota e Q-1 continuam pendentes. O comando de implementação não foi marcado como revisão humana formal.

Referências: [especificação](./spec.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Arquitetura proposta

O [workflow implementado](../../.github/workflows/deploy.yml) tem jobs build e deploy em ubuntu-latest. O primeiro valida a revisão, consulta os metadados Pages, instala somente web/, executa os testes e gera a distribuição. O segundo depende do primeiro, verifica se a revisão continua elegível e entrega o mesmo artefato ao ambiente github-pages. Não há dependência de instalação ou inicialização do servidor Node da raiz para publicar arquivos estáticos.

Fluxo: push/main ou workflow_dispatch/main → validação de elegibilidade → checkout → Node 22 → npm ci → testes web → configure-pages → resolução de base → typecheck/build → validação do artefato/subcaminho → upload-pages-artifact → deploy condicionado → verificação da revisão atual → deploy-pages → URL observada.

Nenhuma camada HTTP/CLI → Service → Store será alterada. Não há domínio novo no backend, tabela, migração ou persistência. O único ajuste de comportamento proposto na interface atende RF-10: evitar chamada ao próprio Pages quando falta uma API externa configurada.

## Decisões e trade-offs

- **D-1 — Branch e eventos:** planejar push em main e workflow_dispatch, com condição explícita `github.ref == 'refs/heads/main'` em ambos os jobs. Não adicionar pull_request nem pull_request_target a este workflow. Main é comprovada localmente e pelo ponteiro local origin/HEAD, ainda sem consulta remota atual. Confirmar antes de implementar. Sem filtros de caminhos na primeira versão: evita esquecer dependências e documentação a custo de builds adicionais.
- **D-2 — Caminho público, proposta condicionada a Q-1:** recomendar o site padrão do repositório. Obter base_path de configure-pages e normalizar para barra inicial/final; para o destino atual esperado, /notas-api/. Passar a base explicitamente a `npm --prefix web run build -- --base=/notas-api/`, com valor real via variável de ambiente de step, sem interpolar texto externo como código shell. Manter vite.config.ts e /opspilot/ no dev. A alternativa /opspilot/ exige um destino compatível aprovado; não produzir um artefato incompatível, renomear o repositório ou presumir configuração de DNS. Q-1 bloqueia a concretização do destino, não os demais desenhos do plano.
- **D-3 — Toolchain e actions:** checkout@v6, setup-node@v6, configure-pages@v5, upload-pages-artifact@v4 e deploy-pages@v4 são a baseline proposta para revisão; não se afirma que sejam todas as versões mais recentes. Resolver tags para SHAs verificados durante a implementação, com comentário da versão. Usar Node 22 com mínimo 22.20, patch efetivamente resolvido registrado no run. O runtime interno das actions é distinto do Node selecionado para npm. Cache npm por web/package-lock.json; não cachear dist ou node_modules. Nenhum PAT ou chave de modelo necessário.
- **D-4 — Permissões:** padrão contents: read no workflow. Build explicita contents: read e pages: read para consultar metadados, sem pages: write ou id-token: write. Deploy explicita contents: read, pages: write e id-token: write, ambiente github-pages, URL a partir de steps.deployment.outputs.page_url. configure-pages com enablement false; não tentar habilitar Pages automaticamente. A configuração administrativa inicial é pré-requisito documentado.
- **D-5 — Concorrência e revisão antiga:** grupo fixo exclusivo `opspilot-web-pages`, no nível do workflow, cancel-in-progress false. Isso serializa publicação e não interrompe deploy ativo. A ordem da fila não é garantia de ordem de commits: dentro do job deploy, após liberação pelo ambiente e antes de deploy-pages, consultar HEAD de main pela API GitHub e comparar ao github.sha. Se divergente, pular publicação com motivo explícito; se a consulta falhar, falhar fechado. Assim um rerun antigo também não substitui a revisão corrente. Não confundir job skipped com deploy concluído. Testar a situação de nova revisão chegando durante build/espera. Uma atualização após a última consulta pode fazer a versão vigente ficar temporariamente atrás do HEAD, mas a serialização impede um run antigo de sobrescrever um deploy mais novo já concluído dentro deste workflow. Publicações por outros workflows devem ser desabilitadas ou compartilhar a mesma disciplina; ações administrativas externas ficam fora dessa garantia.
- **D-6 — API no Pages:** apiBase não deriva de base_path nem de page_url. Preservar a engrenagem e o schema atual de URL. Ao rodar em host github.io, se apiBase aponta à própria origem estática, bloquear envio antes do fetch e orientar configurar API externa HTTPS. Se for API HTTP, orientar HTTPS antes do envio nesse contexto. Manter o comportamento local e preferências por API. Implementar regra pura com testes node:test e teste de UI sem rede; não detectar disponibilidade pela tentativa de criar incidente. Host com domínio próprio requer revisão futura fora do escopo atual. Este ajuste mínimo é necessário porque o default existente usa location.origin; apenas documentação não garante RF-10.
- **D-7 — Escopo do artefato:** upload com path explícito web/dist e nome github-pages. Validar index.html, assets e ausência de symlinks, dados locais, arquivos de ambiente ou node_modules; não abrir arquivos .env para realizar a verificação. Desabilitar sourcemaps de produção permanece no default atual. Não copiar raiz do repositório para o artefato.
- **D-8 — Validação:** npm ci em web/, npm --prefix web test, npm --prefix web run build com base escolhida. Build já chama typecheck, evitando execução redundante na CI. Teste node:test de artefato verifica resolução das URLs locais de script/link para arquivos existentes sob dist e caminho público correto. Smoke em navegador de build Pages deve usar preview com a mesma base, acessar a URL e recarregar sem 404 de assets; seu harness será isolado dos testes locais existentes. Não iniciar o harness completo de backend como dependência do deploy estático. Validação funcional da API HTTPS real é evidência operacional separada.
- **D-9 — README:** substituir a nota de planejamento por instruções reais somente na implementação. Explicar Settings → Pages → Source GitHub Actions, proteção de branch/ambiente, Actions manual/main, permissões, URL do run, base local versus pública, API HTTPS e CORS com origem sem caminho. Sem link anunciado como ativo antes de deploy observado.

## Arquivos afetados na implementação futura

| Arquivo | Alteração prevista |
| --- | --- |
| .github/workflows/deploy.yml | Criar workflow descrito; arquivo ainda inexistente |
| web/package.json | Se necessário, acrescentar comando de validação do artefato com node:test |
| web/package-lock.json | Alterar apenas se uma dependência indispensável for adicionada; proposta usa dependências atuais |
| web/src/settings.ts e web/src/App.tsx | Regra/contexto de configuração obrigatória no Pages, usando schema existente |
| web/tests/ | Testes puros de API no Pages e resolução de assets |
| web/e2e/ e configuração Pages de teste dedicada | Smoke de subcaminho sem modificar os testes de /opspilot/ |
| README.md e web/README.md | Guia operacional consistente, status de publicação e limitações |
| specs/019-web-pages-actions/ | Evidências, decisões resolvidas e progresso real |

Os caminhos futuros não são links para arquivos inexistentes. Não alterar rotas de API, domínio de incidentes, Store ou contratos da feature 018. vite.config.ts permanece intacto na opção recomendada; CLI sobrescreve a base somente no build e preview específicos.

## Dados, schemas e contratos

Não há API HTTP nova. Evento GitHub, revisão, metadados Pages e artefato são os dados de entrega detalhados no [modelo](./data-model.md). O YAML é validado pelas ferramentas de Actions; não criar schema Zod para substituir sua semântica. A interface reutiliza apiBaseSchema/settingsSchema; uma regra pura adicional decide se o envio pode acontecer no host Pages. Não adicionar dependências de backend à aplicação web.

## Estratégia de testes e matriz de aceites

| Aceites | Evidência futura |
| --- | --- |
| CA-1/2/3 | Run push/manual de main; branch diferente sem deploy; falha controlada de teste/build em ambiente de revisão |
| CA-4/5 | Validação de dist, upload no run, needs: build, ambiente e permissões conferidos no YAML e Actions |
| CA-6 | Workflow sem evento de PR; revisão de permissões; nenhuma publicação em PR |
| CA-7 | Teste node:test de assets e smoke no navegador do subcaminho escolhido, incluindo reload |
| CA-8 | Regra pura de elegibilidade, consulta remota e serialização; rerun antigo deve pular publicação |
| CA-9 | Saída page_url somente em deploy concluído, motivo legível no skip/falha |
| CA-10/13 | Revisão dos dois READMEs e execução do roteiro por mantenedor |
| CA-11/12 | Tests da regra Pages antes do fetch; smoke de configuração; integração HTTPS/CORS em API de teste quando disponível |

Não testar via snapshots de texto YAML que apenas espelham a implementação. Usar validação sintática/semântica de workflow na implementação e testes comportamentais das novas regras, inclusive erro da consulta HEAD, branch incorreta, revisão antiga e preferência local preservada. A suíte backend só é necessária se o escopo tocar seu código; isso não está proposto. No planejamento atual nenhum teste, build ou deploy foi executado.

## Riscos, lacunas e passagem de fase

Q-1 continua pendente: a recomendação /notas-api/ não foi aceita implicitamente pelo comando plan. Q-2 permanece parcialmente verificada: gh não está disponível no ambiente inspecionado e não houve consulta autenticada remota para Pages/proteções. Q-4 impede provar uso remoto da API, mas não a entrega estática. Falhas de permissão/ambiente devem ser diagnosticadas, sem elevar a PAT ou habilitar serviço automaticamente.

O plano resolve a proposta técnica de Q-3, sujeita à revisão. Não presume revisão humana formal, aprovação de destino, acesso remoto ou autorização para publicar. Ao fim do planejamento, as tarefas continuavam como marcador. O pedido posterior `/speckit.task` autorizou a [decomposição das tarefas](./tasks.md), concluída documentalmente em 2026-11-06. Após escolha de destino e revisão, implementar e validar quando autorizado. Produzir evidências separadas de build local, workflow revisável e deploy remoto observado; as tarefas não indicam implementação executada.

## Ajustes na implementação autorizada

`/speckit.implement` autorizou executar as tarefas técnicas locais e testar as partes independentes, mantendo revisões formais abertas. Q-1 foi apresentada novamente; sem resposta, não foi fixada uma base pública silenciosamente. O workflow exige a variável pública de repositório PAGES_BASE_PATH e confere sua igualdade com base_path de configure-pages; ausência/divergência bloqueia o deploy. /notas-api/ foi usado somente como fixture de validação local. Essa variável documenta a decisão administrativa necessária sem alterar a base local ou publicar automaticamente.

A branch padrão remota main foi confirmada por git ls-remote --symref. A consulta pública de metadados retornou 404, o que não comprova visibilidade nem configuração Pages; acesso administrativo e publicação continuam pendentes. Build precisa de pages: read para consultar metadados, acrescentado explicitamente sem elevar a escrita.

Os scripts usam JavaScript ESM nativo, sem dependência nova. Testes node:test exercitam dados e falhas reais em fixtures, sem snapshots de YAML. Smoke próprio usa preview na porta 4180, host Pages virtual com assets locais e API simulada, incluindo trace e ambas as decisões. A instalação reprodutível Node 22 foi validada em cópia temporária porque o servidor de desenvolvimento mantinha binding nativo bloqueado no checkout; os arquivos ausentes do checkout foram restaurados com o mesmo lockfile, sem sobrescrever arquivos em uso. Ver [evidências](./validation.md).


## Ajuste de CI autorizado — 2026-11-08

Após evidência de Not Found em configure-pages, o pedido direto de ajuste autoriza usar os metadados Pages como base automática de produção. Esta decisão substitui a obrigatoriedade de PAGES_BASE_PATH descrita anteriormente em D-2; a variável passa a ser uma restrição opcional e, se definida, continua exigindo correspondência com os metadados. Domínio próprio com base vazia resulta em /. Preservam-se normalização, testes, validação de artefato e smoke existentes. A configuração local /opspilot/ não muda.

D-4 continua aplicável: enablement false, sem PAT nem habilitação administrativa com GITHUB_TOKEN. Acrescentar diagnóstico específico após falha de configure-pages, indicando Settings → Pages → Source: GitHub Actions, disponibilidade e permissões. Falha de metadados permanece fatal. Não marcar revisão humana ou publicação remota como concluída.
