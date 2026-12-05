# Pesquisa e decisões

Referências: [spec](./spec.md), [plano](./plan.md).

## Fontes

- [GitHub Status — API pública](https://www.githubstatus.com/api) e [endpoint](https://www.githubstatus.com/api/v2/status.json), verificados na especificação.
- [Cloudflare Status — API pública](https://www.cloudflarestatus.com/api) e [endpoint](https://www.cloudflarestatus.com/api/v2/status.json), verificados na especificação. A documentação orienta usar API em vez de scraping e User-Agent identificável.
- [Node.js 22 — AbortSignal.timeout](https://nodejs.org/docs/latest-v22.x/api/globals.html#static-method-abortsignaltimeoutdelay), consultado via Context7 nesta fase: cria um novo sinal abortado após o atraso informado.
- [Node.js 22 — testes](https://nodejs.org/docs/latest-v22.x/api/test.html), consultado via Context7: mocks de temporizadores controlam APIs especificadas; não há garantia consultada de que substituir setTimeout controle temporizadores internos de AbortSignal.timeout.

Context7 retornou anteriormente a API administrativa Statuspage, autenticada e inadequada a este uso. As fontes públicas dos provedores definem o contrato sem chave.

## Decisões

- Confirmados pelo usuário: seis segundos por tentativa, no máximo três tentativas no total.
- Propostos: timeout/rede/5xx repetíveis; outros HTTP e JSON/schema inválido encerram cedo. Sem backoff adicional ou retry oculto.
- Fetch nativo injetável, sem SDK ou biblioteca de resiliência. Serviço separado protege domínio/store de I/O externo.
- Registro mantém tools síncronas e inclui uma Promise<string>; a CLI precisa aguardar antes do finally.
- Não instalar jq, não usar segredo, não persistir status externo, não adicionar LLM/chat routing.
- Testes com fake fetch e fábrica de timeout controlada, sem rede nem espera real de seis segundos. Não tratar os estados publicados durante consulta documental como fixtures de estado atual.

Após /speckit.implement, o desenho de repetição descrito foi adotado e testado com fake fetch. Confirmações verbais do usuário continuam restritas ao prazo e ao máximo de tentativas; não se atribui aprovação humana final automática.

Implementação validada com 110 testes e checagem de tipos da aplicação no Node.js 24.16.0. Testes de timeout controlam a fábrica AbortSignal.timeout e a rejeição do fetch/leitura, sem esperar seis segundos ou usar rede. O exemplo simulado 004 passa execução e tipo isoladamente; checagem conjunta dos exemplos tem erro preexistente/externo à feature no exemplo 002.
