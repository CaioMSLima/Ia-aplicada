# Especificação 019 — Deploy da War Room no GitHub Pages via Actions

Data: 2026-11-06. Estado: rascunho para revisão; Q-1 pendente. Pedido: `/speckit.specify Deploy do web/ no Pages via Actions upload-pages-artifact + deploy-pages, permission, README (ATUALIZAR)`.

Referências: [constituição](../constitution.md), [feature web](../018-war-room-web/spec.md), [README principal](../../README.md), [README web](../../web/README.md), [plano pendente](./plan.md), [tarefas pendentes](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Contexto e problema

A War Room possui build estático independente em web/, mas ainda não há workflow de publicação no repositório. O operador precisa de publicação reproduzível via GitHub Actions, com resultado rastreável e documentação que diferencie a interface publicada da API operacional.

O remoto local inspecionado é CaioMSLima/notas-api e a branch atual é main. Isso não confirma a configuração remota de Pages, a branch padrão remota, a visibilidade do repositório ou a disponibilidade do recurso no plano da conta. Esses pré-requisitos precisam ser verificados antes da primeira publicação.

A [configuração atual do Vite](../../web/vite.config.ts) fixa /opspilot/. O endereço padrão de um site de projeto no Pages contém o nome do repositório; para o remoto atual, o endereço esperado é https://caiomslima.github.io/notas-api/, condicionado à habilitação do serviço. Publicar o build atual diretamente pode causar 404 nos assets. A escolha do caminho é Q-1; esta especificação não altera a decisão da feature 018 silenciosamente.

O Pages hospeda somente arquivos estáticos. A API Node/SQLite continuará em destino separado. A interface já permite configurar sua URL pela engrenagem; credenciais do modelo ficam na API e não podem entrar no artefato público.

## 2. Histórias de usuário

- **US-1:** Como mantenedor, quero publicar uma revisão válida da interface pela branch de publicação, para disponibilizar atualizações reproduzíveis.
- **US-2:** Como mantenedor, quero iniciar uma publicação manual da branch autorizada, para repetir uma entrega sem alterar o conteúdo.
- **US-3:** Como revisor, quero que validações com falha impeçam o deploy, para preservar a publicação anterior.
- **US-4:** Como operador, quero abrir a URL publicada e configurar a API, para usar chat, trace e aprovação no navegador.
- **US-5:** Como colaborador, quero um README atualizado com pré-requisitos e diagnóstico, para publicar e investigar falhas sem confundir frontend e backend.

## 3. Requisitos funcionais

- **RF-1:** Disponibilizar workflow GitHub Actions de publicação da aplicação web estática, com execução automática em push na branch de publicação e execução manual restrita à mesma branch. Proposta de branch: main, sujeita à confirmação remota no planejamento.
- **RF-2:** Instalar dependências de forma reproduzível pelo lockfile de web/ e gerar seu build com a família Node 22 suportada pelo projeto. Falhas de instalação, testes web, typecheck ou build devem impedir a publicação daquele run.
- **RF-3:** Publicar exclusivamente o resultado estático do build. Não incluir banco local, código do servidor, arquivos de ambiente, chaves ou diretórios de dependências no artefato.
- **RF-4:** Utilizar actions/upload-pages-artifact para entregar o build e actions/deploy-pages para publicá-lo, conforme pedido explícito. O deploy deve consumir o artefato do próprio run e depender do sucesso da geração e do upload.
- **RF-5:** Definir permissões mínimas: contents: read para leitura do checkout; pages: write e id-token: write no job de publicação. Validações de pull requests, se previstas no planejamento, não recebem autorização de deploy nem publicam.
- **RF-6:** Associar a publicação ao ambiente github-pages, respeitar suas regras de proteção e expor a URL efetiva de deploy no resultado do Actions.
- **RF-7:** O HTML, JavaScript, CSS e demais assets devem funcionar no caminho público escolhido em Q-1, inclusive no acesso direto e na recarga. Preservar /opspilot/ no desenvolvimento local, salvo mudança explicitamente revisada.
- **RF-8:** Impedir publicações concorrentes sobrepostas. A estratégia de concorrência não pode permitir que um run antigo substitua uma publicação mais recente já concluída. Definir a política concreta no planejamento.
- **RF-9:** Não publicar quando falharem validação, upload, permissões ou proteção de ambiente. Registrar o estágio com falha no Actions e não alegar sucesso nem substituir deliberadamente a versão anterior por conteúdo incompleto.
- **RF-10:** Preservar configuração da API pela engrenagem, chat, trace tipado e Aprovar/Negar. O deploy não pode transformar a origem estática do Pages em destino de POST /chat nem exigir chaves de modelo no navegador. Na ausência de API configurada, manter a orientação para configurá-la, sem alegar disponibilidade do backend.
- **RF-11:** Atualizar o README principal e alinhar o README web, indicando pré-requisitos, Pages com fonte GitHub Actions, branch e ambiente, permissões, instalação/build local, disparo automático/manual, consulta à execução, URL e caminho públicos, e diagnóstico de 404 de assets ou falha de deploy.
- **RF-12:** A documentação deve explicar a API externa acessível por HTTPS, sua configuração na engrenagem e CORS com a origem exata do site, sem caminho. Para o domínio padrão deste proprietário, o exemplo de origem é https://caiomslima.github.io; /notas-api/ ou /opspilot/ não compõem a origem. Não inventar um endereço de API implantada.
- **RF-13:** Distinguir nas evidências validação local, configuração pronta para publicar e deploy remoto realmente concluído. Registrar URL e run somente quando observados; o README não deve anunciar publicação existente antes disso.
- **RF-14:** Documentar que habilitar Pages, selecionar GitHub Actions como fonte e ajustar proteção de ambiente são pré-requisitos administrativos. A implementação futura deve produzir configuração revisável antes de qualquer publicação; esta fase não altera configurações remotas.

As actions pedidas são restrições do usuário. Versões, estrutura do YAML, cache, filtros de arquivos, política de concorrência, seleção da base de produção e comandos de verificação pertencem ao planejamento.

## 4. Critérios de aceite em EARS

- **CA-1:** Quando ocorrer push elegível na branch de publicação, o workflow deve validar e gerar a interface antes de tentar publicá-la.
- **CA-2:** Quando o mantenedor solicitar execução manual na branch autorizada, o workflow deve realizar a mesma validação e publicação; quando a branch não for autorizada, não deve publicar.
- **CA-3:** Quando instalação, testes, typecheck ou build falhar, o workflow deve falhar e não executar o deploy daquele run.
- **CA-4:** Quando o build for válido, o upload deve conter somente a distribuição estática esperada, e o deploy deve utilizar o artefato do mesmo run.
- **CA-5:** Quando o deploy iniciar, o job deve dispor de pages: write e id-token: write, estar vinculado ao ambiente github-pages e depender do sucesso do upload.
- **CA-6:** Quando houver apenas uma validação de pull request, nenhuma etapa deve publicar ou obter permissões de escrita de Pages por esse evento.
- **CA-7:** Quando o visitante abrir e recarregar a URL aprovada em Q-1, a interface e seus assets devem carregar sem 404 decorrente de base incorreta.
- **CA-8:** Quando duas revisões elegíveis forem processadas em concorrência, a política deve impedir que uma publicação antiga sobrescreva uma mais recente já concluída.
- **CA-9:** Quando o deploy concluir, a execução deve apresentar a URL efetiva; quando falhar, não deve indicar publicação concluída.
- **CA-10:** Quando um operador seguir o README desde um repositório sem Pages habilitado, ele deve encontrar os passos de habilitação, fonte Actions, branch, ambiente, disparo e consulta ao resultado, sem precisar adivinhar esses valores.
- **CA-11:** Quando a interface HTTPS estiver configurada para uma API HTTPS de teste com CORS adequado, o chat e o fluxo 202/Aprovar/Negar devem continuar usando essa API; nenhuma chave de modelo deve ser necessária no cliente. A validação pode usar API de teste, sem mutação no ambiente de trabalho.
- **CA-12:** Quando não houver API publicada ou CORS bloquear o acesso, a documentação deve permitir identificar a separação entre sucesso do deploy estático e indisponibilidade do backend, inclusive o risco de conteúdo misto ao usar HTTP a partir da página HTTPS.
- **CA-13:** Quando os arquivos de documentação forem revisados, os dois READMEs devem apresentar caminho e instruções consistentes e distinguir status planejado de deploy comprovado.

## 5. Fora de escopo

- Hospedagem da API, SQLite, modelos, migrações ou provisionamento de infraestrutura do backend.
- Novo domínio personalizado, DNS, renomear repositório ou criar outro repositório sem escolha explícita do usuário.
- Alterações em incidentes, gravidades, ferramentas, rotas da API ou políticas de aprovação.
- Autenticação nova, publicação de segredos, desabilitar CORS ou usar wildcard como solução para configuração.
- Preview público por pull request, novas rotas de SPA, redesign ou alteração das regras de negócio.
- YAML, alteração da base, commit, push, habilitação remota de Pages e publicação nesta fase de especificação.

## 6. Questões em aberto e passagem de fase

- **Q-1 — Decisão do usuário pendente:** publicar no caminho padrão /notas-api/ ou preservar /opspilot/ por um destino compatível a definir? Pergunta enviada durante a especificação. Não tratar ausência de resposta como autorização para renomear/mover o projeto ou mudar a base vigente.
- **Q-2 — Verificação no planejamento:** confirmar branch padrão/publicação remota e disponibilidade de Pages/Actions, além de restrições do ambiente github-pages. Main é evidência local, não confirmação administrativa remota.
- **Q-3 — Planejamento:** definir concorrência, versões verificadas das actions, tratamento da base em produção e evidências de validação do artefato no subcaminho escolhido.
- **Q-4 — Dependência operacional:** a URL da API de produção não foi fornecida. O deploy estático pode ser implementado sem ela, preservando a engrenagem; a comprovação de integração no site publicado exige API HTTPS disponível e CORS configurado. O deploy do backend fica fora do escopo.

Revisão humana da especificação continua pendente. Na fase de especificação, plano e tarefas foram criados como marcadores; os pedidos posteriores `/speckit.plan` e `/speckit.task` autorizaram elaborar o plano técnico e decompor tarefas, mantendo Q-1 aberta e sem presumir aprovação formal. As tarefas técnicas continuam pendentes de implementação.

## Fontes e evidências

Inspeção local em 2026-11-06: memória, constituição, comando de especificação, READMEs, configuração Vite, scripts/lockfile declarado em web/, remoto e branch. Próximo número livre: 019. Nenhum arquivo .env foi lido e nenhuma configuração remota foi alterada.

Documentação oficial consultada via Context7 (/websites/github_en_pages) e conferida na web: [workflows personalizados, artefatos e permissões](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) e [hospedagem estática e URL de sites de projeto](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). A escolha de versões efetivas será verificada novamente no planejamento.

Passagem de fase — 2026-11-06: `/speckit.plan` identificado como referente à feature 019, última feature indicada. [Plano](./plan.md) e complementos produzidos para revisão: [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md) e [roteiro](./quickstart.md). D-2 recomenda o caminho padrão /notas-api/, condicionado à resposta de Q-1. D-6 registra o ajuste mínimo de configuração da API necessário para cumprir RF-10. Não houve alteração de requisitos, implementação, testes ou publicação. Revisão humana da especificação e do plano continuam pendentes.

Decomposição — 2026-11-06: `/speckit.task` autorizou produzir [tarefas ordenadas e verificáveis](./tasks.md), preservando o planejamento concluído e separando revisão humana, implementação local, publicação estática e integração HTTPS da API. Q-1/Q-2/Q-4 e suas dependências permanecem explícitas; nenhum código, teste, workflow ou deploy foi executado nesta fase.


Implementação — 2026-11-06: /speckit.implement autorizou o trabalho técnico local. Workflow, regras da UI, validação de artefato, testes e guias operacionais foram implementados e validados; ver [evidências](./validation.md). Q-1 permanece pendente e a variável pública PAGES_BASE_PATH deve registrar a escolha antes de publicar, com conferência dos metadados Pages. /notas-api/ é apenas fixture de testes; desenvolvimento /opspilot/ preservado. Branch remota main confirmada; configuração administrativa e deploy não observados. Revisões humanas e integração HTTPS remota permanecem abertas.
