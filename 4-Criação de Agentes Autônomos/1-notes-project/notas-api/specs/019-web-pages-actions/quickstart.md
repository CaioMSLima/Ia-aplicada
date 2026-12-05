# Quickstart 019 — Roteiro de publicação proposto

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [README web](../../web/README.md).

O workflow, a validação de artefato e o smoke Pages dedicado estão implementados e validados localmente; ver [evidências](./validation.md). Na fase anterior este roteiro era uma proposta, sem execução. Q-1 continua sem resposta e nenhuma publicação remota ocorreu.

## Pré-requisitos

Node 22.20+ da família 22, npm e lockfile de web/. Acesso de mantenedor ao repositório e disponibilidade de GitHub Pages/Actions. Confirmar branch remota de publicação; a proposta é main. Não ler .env ou usar chaves do modelo para instalar/buildar a interface.

## Comandos já disponíveis, a partir da raiz

```powershell
npm --prefix web ci
npm --prefix web test
npm --prefix web run build
```

O último comando já executa typecheck. O build atual usa /opspilot/, assim como desenvolvimento e preview. Não alterar o servidor de trabalho do usuário para validar a publicação.

## Simulação local da proposta /notas-api/

Esse caminho foi usado como fixture de teste, sem definir o destino público. Comandos suportados e validados localmente:

```powershell
npm --prefix web run build -- --base=/notas-api/
$env:PAGES_BASE_PATH = '/notas-api/'
npm --prefix web run validate:pages
npm --prefix web run test:pages
npm --prefix web run preview -- --base=/notas-api/ --port 4180
```

O smoke automatizado inicia e encerra preview próprio na porta 4180. Para inspeção manual, usar o último comando e abrir http://127.0.0.1:4180/notas-api/; não deixar esse preview ativo ao rodar o smoke. A porta deve estar livre; o servidor usa strictPort. Encerrar somente esse preview ao terminar. Preview não é servidor de produção.

Para restaurar a distribuição local padrão, executar novamente npm --prefix web run build. O E2E atual usa /opspilot/ e outras portas; não executar esses testes sobre o build /notas-api/ sem restaurar ou usar configuração dedicada. O smoke Pages futuro terá processo próprio e cleanup.

## Configuração remota futura, após implementação revisada

1. Resolver Q-1, confirmar main e revisar o workflow concreto antes de disponibilizá-lo na branch que dispara publicação.
2. Em Settings → Pages → Build and deployment, escolher Source: GitHub Actions. Se recurso indisponível, conferir visibilidade/plano/política; não assumir habilitação.
3. Conferir ambiente github-pages e limitar publicação à branch autorizada. Se houver revisão de ambiente exigida, ela permanece necessária.
4. Criar a variável pública PAGES_BASE_PATH em Settings → Secrets and variables → Actions → Variables com o caminho aprovado; para o destino padrão seria /notas-api/. O valor precisa coincidir com os metadados Pages. Revisar permissões: contents/pages read no build; pages/id-token write somente no deploy. Não adicionar PAT ou chave de modelo.
5. Após publicação autorizada do workflow no repositório, um push elegível dispara o fluxo; para execução manual, usar Actions → workflow da interface → Run workflow → main. Escolher outra branch deve pular o deploy.
6. Conferir instalação, testes, build, validação, upload, verificação HEAD e deploy. URL final deve vir do output real de deploy-pages. Job skipped não comprova atualização do site.
7. Abrir a URL observada e recarregar. Registrar run, SHA, base, versão Node e resultado do smoke como evidências. Não anunciar o endereço hipotético como entrega realizada.

## API operacional

Pages serve a interface; não executa a API. Na engrenagem, configurar URL HTTPS real fornecida pelo operador. Configurar OPSPILOT_CORS_ORIGINS na API com a origem exata, por exemplo o array JSON ["https://caiomslima.github.io"], sem subcaminho. Não é fornecido aqui um destino de API fictício.

Validar chat/trace e Aprovar/Negar em API de teste apropriada, sem criar incidente no banco de trabalho como smoke involuntário. Uma API apenas local HTTP não comprova integração do site público. O default continua location.origin; o envio agora é bloqueado no host Pages quando aponta à própria origem estática ou a HTTP, com orientação à engrenagem antes de fetch.

## Diagnóstico e limites

- 404 de JS/CSS: conferir a base de build versus a URL efetiva, sem confundir com rota /chat.
- 404 em /chat na origem Pages: a API externa não foi configurada; a publicação não oferece backend.
- Falha configure-pages: conferir fonte GitHub Actions e disponibilidade/permissões do repositório.
- Deploy bloqueado: conferir ambiente, revisão humana, branch e pages/id-token write.
- Publicação skipped: conferir branch/ref e SHA versus HEAD; não rerodar revisão antiga esperando sobrescrever a atual.
- Falha de API no navegador: conferir HTTPS, certificado, URL e CORS; não repetir automaticamente uma mutação com resultado desconhecido.

Não há deploy, commit, push ou configuração remota executados. example.ts foi dispensado: o contrato é demonstrado pelos testes automatizados e CLI real, sem exemplo fictício. A instalação Node 22 foi conferida em cópia isolada, preservando o servidor de trabalho; ver evidências antes de repetir npm ci com Vite aberto no Windows.
