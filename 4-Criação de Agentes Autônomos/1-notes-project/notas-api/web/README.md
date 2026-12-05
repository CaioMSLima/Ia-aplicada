# OpsPilot — War Room

Interface React + TypeScript, servida por Vite sob `/opspilot/`. Siga as [diretrizes de design](../.github/instructions/designn.instrucions.md).

## Desenvolvimento

Na raiz do repositório, abra um terminal para a API:

```powershell
$env:CHAT_MODE = 'local'
$env:OPSPILOT_CORS_ORIGINS = '["http://127.0.0.1:5173","http://127.0.0.1:4173"]'
npm run dev -- --port 3000
```

Em outro terminal, também na raiz:

```powershell
npm --prefix web ci
npm --prefix web run dev
```

Abra http://127.0.0.1:5173/opspilot/ e configure pela engrenagem a URL da API como http://127.0.0.1:3000/. A configuração inicial usa a origem da página; o Vite não faz proxy da API.

Node 22.20+ (família 22 do projeto). Dependências exatas no [package.json](./package.json) e [lockfile](./package-lock.json). Vite usa `envDir: false`, sem leitura de arquivos de ambiente.

## Operação

- Chat envia `POST /chat` com `approvalMode: "required"`. Leitura retorna 200; abertura/resolução de incidente autorizadas geram 202 antes da escrita.
- O cartão permite Aprovar/Negar; decisão e efeito local são atômicos. Perda de resposta é reconciliada por GET, sem repetir automaticamente o POST.
- “Ver raciocínio” mostra eventos tipados de execução; respeita conteúdo ocultado do snapshot.
- Trocar API encerra o contexto da tela e descarta respostas tardias. Prefixos de caminho da API são preservados.
- URL, tema e identificador operacional por API são salvos no navegador. Conversa e token de decisão ficam somente em memória e não são restaurados ao recarregar.
- Propostas expiram em 15 minutos. Uma nova mensagem gera outra proposta; a proteção contra duplicação é por proposta.
- Clientes que omitem required mantêm o comportamento legado. CORS e userId não constituem autenticação de usuários.

## Validação

```powershell
npm --prefix web run typecheck
npm --prefix web test
npm --prefix web run build
npm --prefix web run test:e2e
```

O harness Playwright usa desenvolvimento na porta 5173, preview na 4173 e API local de teste em memória na 4319. Não usa modelos externos ou o banco de trabalho. Se necessário, prepare Chromium com `node web/node_modules/@playwright/test/cli.js install chromium`, a partir da raiz.

`npm --prefix web run preview` serve o build em http://127.0.0.1:4173/opspilot/. Preview é validação local; não é servidor de produção. Nenhum deploy foi realizado.

Veja [contratos](../specs/018-war-room-web/contracts/README.md), [plano](../specs/018-war-room-web/plan.md) e [evidências](../specs/018-war-room-web/validation.md).

## Gravidades

Use low (baixa), medium (média) ou high (alta). O chat aceita a escrita mediu como medium. Exemplo: “abra um incidente medium do checkout”. Gravidade deve constar na mensagem atual; o agente não deve deduzi-la de uma conversa anterior. Após atualizar o código, reinicie a API e recarregue a página para alinhar os contratos.


## GitHub Pages — workflow implementado, publicação pendente

O [workflow](../.github/workflows/deploy.yml) publica somente dist após testes, typecheck, validação de assets e smoke de navegador. A base local continua /opspilot/; em produção, o build recebe automaticamente a base dos metadados Pages. A variável pública de repositório PAGES_BASE_PATH é opcional: quando definida, exige correspondência com esses metadados. Nenhum deploy remoto foi comprovado nesta sessão.

Antes da primeira execução, selecione Settings → Pages → Build and deployment → Source: GitHub Actions. Se configure-pages retornar Not Found, confira essa configuração, a disponibilidade do Pages e as permissões do repositório. O workflow inclui uma mensagem de diagnóstico e mantém a falha; não ignora metadados indisponíveis. A habilitação automática exige token administrativo adicional e não é tentada com GITHUB_TOKEN.

Habilitação, permissões, ambiente e execução push/manual/main estão no [guia do README principal](../README.md#publicação-da-interface-no-github-pages). Build tem contents/pages read; deploy tem contents read, pages write e id-token write. O workflow não habilita Pages automaticamente, não usa PAT e não publica por PR ou branch diferente. Rerun de revisão antiga é ignorado após comparar ao HEAD remoto.

Para testar o subcaminho padrão proposto, a partir da raiz (é validação local, não escolha de destino nem deploy):

```powershell
npm --prefix web ci
npm --prefix web test
$env:PAGES_BASE_PATH = '/notas-api/'
npm --prefix web run build -- --base=/notas-api/
npm --prefix web run validate:pages
npm --prefix web run test:pages
```

O smoke usa preview próprio na porta 4180 e não inicia o backend. Em CI, instala Chromium; localmente, se faltar, use `node web/node_modules/@playwright/test/cli.js install chromium`. Para inspeção manual, `npm --prefix web run preview -- --base=/notas-api/ --port 4180` serve http://127.0.0.1:4180/notas-api/. Encerre o preview antes de executar o smoke. Para restaurar o build local de /opspilot/, execute `npm --prefix web run build` antes do harness E2E anterior.

Configure a API HTTPS separada pela engrenagem e libere sua origem Pages exata no CORS da API; no domínio padrão deste proprietário, use https://caiomslima.github.io, sem subcaminho. A interface detecta hosts github.io e bloqueia envio à própria origem estática ou HTTP antes do fetch, preservando HTTP local fora desse host. A engrenagem continua acessível e o texto da mensagem é preservado. Não envie chaves de modelo ao navegador. Domínio próprio requer revisão dessa regra; não foi incluído nesta feature.

404 de assets: conferir PAGES_BASE_PATH versus metadados e build. Falha na checagem HEAD: o deploy falha fechado. Deploy ignorado por revisão antiga: consultar o run da revisão atual. Página carrega mas chat falha: conferir URL HTTPS real, certificado e CORS da API. Consulte [evidências e limites](../specs/019-web-pages-actions/validation.md) e o [quickstart](../specs/019-web-pages-actions/quickstart.md).

## Trace do modo equipe

O painel “Ver raciocínio” reconhece **Handoff** inline e persistido nos snapshots v3, com Origem, Destino e Objetivo. O objetivo público é uma frase aprovada por papel; o brief privado do supervisor e o blackboard não são enviados ao painel. Conteúdo ocultado pela política da API permanece sinalizado, e snapshots v1/v2 continuam aceitos.

A seleção team é explícita pelo contrato HTTP ou por `npm run chat -- --strategy team`; não foi acrescentado seletor na interface. Veja [quickstart](../specs/020-modo-equipe/quickstart.md) e [validação](../specs/020-modo-equipe/validation.md).
