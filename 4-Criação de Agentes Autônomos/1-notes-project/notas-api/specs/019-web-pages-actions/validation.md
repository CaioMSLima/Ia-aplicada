# Validação 019 — GitHub Pages via Actions

Data: 2026-11-06. `/speckit.implement` autorizou implementação técnica local e testes; Q-1 não respondida. Nenhuma revisão humana formal marcada. Sem commit, push, configuração remota de Pages ou deploy.

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [workflow](../../.github/workflows/deploy.yml), [README](../../README.md), [README web](../../web/README.md).

## Resultado observado

| Verificação | Resultado |
| --- | --- |
| Instalação reproduzível | npm ci em cópia temporária com Node 22.20.0 oficial, checksum SHA256 conferido: 33 pacotes, sem dependência nova |
| node:test web | 15 testes passaram, zero falhas/cancelamentos/skips/todo no Node 22.20.0: seis de artefato/elegibilidade, dois de API Pages, sete anteriores |
| Typecheck/build Pages | Passou no Node 22.20.0, fixture --base=/notas-api/, 120 módulos e três arquivos estáticos |
| Artefato | Três arquivos e dois assets referenciados validados na base /notas-api/ |
| Smoke Pages | Dois testes Chromium passaram em 6,0 s: carregar/recarregar, configuração da API, bloqueio antes de fetch, HTTPS simulada, trace tipado, Negar/Aprovar |
| Typecheck/build local | Passou no checkout com Node 22.20.0; base padrão /opspilot/ restaurada ao final |
| E2E local anterior | Cinco testes passaram em 27,2 s: chat/trace/aprovação/temas/foco/mobile, settings, API de teste/CORS, reconciliação sem repetir POST, desenvolvimento/reload |
| Workflow | actionlint 1.7.12 passou sem diagnósticos, executável oficial com checksum de release conferido; shellcheck/pyflakes externos não executados |
| CLI de base | pages.mjs base produziu base=/notas-api/ em GITHUB_OUTPUT temporário |

O smoke Pages interceptou um host HTTPS github.io virtual para servir assets locais e usou API simulada. Não acessou Pages real nem API pública. O harness anterior usou API local de teste em memória, preservando o banco de trabalho. Reutilizou somente o frontend já aberto; a configuração temporária de teste foi removida. O harness Pages não inicia backend. Nenhum processo de trabalho foi encerrado.

## Cobertura técnica

Workflow separa build/deploy, com SHAs oficiais fixados. Build tem contents/pages read, sem escrita; deploy tem contents read, pages write e id-token write. Ambos limitados a main; sem PR. configure-pages mantém enablement false. Upload exclusivo de web/dist, nome github-pages; needs: build protege o deploy. Validador e smoke passam antes do upload.

Grupo exclusivo com cancel-in-progress false serializa este workflow. A consulta de HEAD ocorre depois das regras de ambiente e antes de deploy-pages. Testes cobrem revisão igual, antiga, branch incorreta, erro remoto e resposta malformada. Erro bloqueia; divergência pula o step e registra motivo. Run sem deploy não prova atualização. A garantia não cobre outros workflows sem a mesma disciplina ou ações administrativas externas.

PAGES_BASE_PATH é variável pública obrigatória conferida contra base_path normalizado; ausência e divergência testadas. /notas-api/ é fixture, não resposta presumida a Q-1. Base local Vite /opspilot/ preservada. Scripts usam Node ESM nativo, sem alteração de dependências/lockfile.

Validador cobre JS/CSS existentes e base, arquivos ausentes, nomes proibidos, symlink/junction, traversal e asset externo. Inspeciona nomes e metadados proibidos sem abrir conteúdo .env. A regra da UI respeita fronteiras de host github.io, preserva HTTP fora do Pages e exige API externa HTTPS nesse host antes do envio. Usa o alerta e a descrição acessível existentes do composer e preserva o rascunho.

## Leitura remota e actions

git ls-remote --symref origin HEAD confirmou refs/heads/main e SHA 04f142db8d3cc8473fe3d8e0c0cb2c200944a330. A API pública de metadados retornou 404; isso não confirma privacidade, inexistência ou ausência de Pages. Configurações administrativas/proteções permanecem sem verificação. Não foram extraídas credenciais do Git para contornar esse limite.

Tags oficiais consultadas via git ls-remote:

| Action | Tag | SHA fixado |
| --- | --- | --- |
| actions/checkout | v6 | d23441a48e516b6c34aea4fa41551a30e30af803 |
| actions/setup-node | v6 | 249970729cb0ef3589644e2896645e5dc5ba9c38 |
| actions/configure-pages | v5 | 983d7736d9b0ae728b81ab479565c72886d7745b |
| actions/upload-pages-artifact | v4 | 7b1f4a764d45c48632c6b24a0339c27f5614fb0b |
| actions/deploy-pages | v4 | d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e |

## Falhas corrigidas antes da execução final

Teste de limpeza Windows tentou remover diretório como arquivo: corrigido para rmdirSync em diretórios. Teste de trace encontrou também texto da ajuda lateral: seletor restringido ao summary. As execuções finais passaram após ambas as correções.

Tentativa de npm ci no checkout encontrou binding Rolldown bloqueado pelo Vite aberto. A instalação completa foi feita em cópia isolada com o mesmo lockfile. Arquivos de dependências removidos pela tentativa foram restaurados copiando somente ausentes, sem sobrescrever arquivos em uso. Build e cinco E2E passaram no checkout depois. A tentativa via npx resolveu Node padrão 24 e não foi usada como evidência da versão 22; o binário oficial 22.20.0 verificado foi invocado explicitamente nas validações finais.

## Pendências reais

- Q-1: escolher destino e registrar PAGES_BASE_PATH no repositório. Ausência bloqueia o workflow antes do deploy.
- Conferir/habilitar Pages com Source GitHub Actions e ambiente por ação administrativa autorizada. Branch remota e SHAs confirmados não provam configuração administrativa.
- Nenhum run Actions, upload remoto, page_url ou site publicado observado. actionlint e testes locais não comprovam permissões efetivas.
- API HTTPS remota de teste não fornecida: CA-11 público depende dela e de CORS; simulação/local não é essa evidência.
- Branch inelegível, falha e concorrência reais no Actions não exercitadas; testes cobrem lógica local.
- Domínio próprio exige revisão da detecção github.io fora do escopo atual. Sem auditoria com leitor de tela real.
- Backend inalterado: suíte backend completa não repetida nesta feature. Revisões H019-01/02/03 continuam abertas.

Implementação local pronta para revisão não equivale a publicação ou conclusão dos aceites remotos.


## Ajuste solicitado em 2026-11-08

Pedido direto autorizou ajustar o workflow existente para [deploy.yml](../../.github/workflows/deploy.yml), sem criar uma segunda publicação por push. Eventos push/main e manual, Node 22, upload exclusivo de web/dist e deploy-pages com ambiente github-pages foram preservados. As permissões globais agora incluem contents: read, pages: write e id-token: write; os jobs mantêm suas permissões explícitas. O comando npm run build passou a executar com working-directory: web, preservando a base validada por PAGES_BASE_PATH. A [configuração Vite](../../web/vite.config.ts) foi inspecionada e já contém base: "/opspilot/"; não precisou de alteração. Links para o workflow foram atualizados.

Verificação desta alteração: releitura do YAML e confirmação de um único workflow no diretório. Build, testes e actionlint não foram executados novamente: o terminal e o runtime Node falharam ao iniciar com helper_unknown_error: setup refresh had errors. Os resultados anteriores acima pertencem à validação de 2026-11-06. Não houve push, publicação remota nem marcação de revisão humana. O requisito operacional existente de configurar PAGES_BASE_PATH compatível com os metadados Pages permanece.


## Correção após falha remota de metadados — 2026-11-08

Screenshot fornecido pelo usuário mostra Not Found em configure-pages; o build não chegou a executar. Pedido de ajuste autorizou base automática pelos metadados, com PAGES_BASE_PATH opcional e ainda validada quando definida, e diagnóstico explícito no workflow após falha dessa action. A habilitação inicial continua exigindo Settings → Pages → Source: GitHub Actions; enablement true exigiria token adicional conforme o contrato oficial da action v5. Não foi introduzido token nem alterada configuração remota.

Conferência estática: fallback para base_path ou /, comparação/normalização existente preservada, condição de diagnóstico restrita à falha do step pages, falha permanece bloqueando deploy. README principal e web atualizados. Terminal indisponível por helper_unknown_error: setup refresh had errors; build, testes e actionlint não executados nesta correção. Nenhuma evidência de sucesso remoto, push ou revisão humana presumida.
