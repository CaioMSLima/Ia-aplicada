# Roteiro de execução e validação — Feature 011

Referências: [plano](./plan.md), [contratos](./contracts/README.md).

Status: instrumentação e script implementados em 2026-10-30. Comandos abaixo partem da raiz que contém package.json. Revisão humana final pendente.

## Pré-requisitos

Node.js 22, dependências instaladas e configuração local já utilizada pelo chat. Nunca copiar credenciais para documentos ou ler .env para validação. Para o script: Bash e curl disponíveis no mesmo ambiente; no Windows, Git Bash ou WSL com Node acessível. Confirmar a porta do servidor ao iniciar.

## Comandos existentes

```sh
npm run typecheck
npm test
npm run dev
```

Testes devem usar fakes e servidor local efêmero; não exigem chave de provedor. npm run dev inicia a aplicação conforme configuração existente e não constitui teste de consumo real por si só.

## Executar a conversa longa

Com servidor já iniciado em outro terminal e URL ajustada à porta efetiva:

```sh
CHAT_URL=http://localhost:3000/chat CHAT_USER_ID=operador CHAT_TURNS=3 bash scripts/conversa-longa.sh
```

Saída ilustrativa:

```text
turno=1 promptTokens=100
turno=2 promptTokens=240
turno=3 promptTokens=indisponivel
```

No modo local, esperar zero. O roteiro LLM configurado pode consumir créditos e é opcional; não é executado automaticamente pela suíte. Valores não precisam crescer a cada turno. Verificar que todas as respostas reutilizam conversationId e que metrics.contextBreakdown contém fontes e total estimados.

## Validação automatizada

Executar typecheck e suíte após as alterações. Cobertura exigida: arredondamento e Unicode; extração tolerante de usage; soma em ciclo de ferramentas; estimativas do contexto enviado; isolamento de turnos e aprendizado; modo local; serialização HTTP; script com servidor fake e falhas. Executar a cobertura Bash em ambiente com Bash/curl; indisponibilidade deve ser registrada como limitação, não como aprovação dos testes do script.

Evidência em 2026-10-30: npm run typecheck passou; npm test passou com 202 testes, zero falhas/ignorados. Script executado em Git Bash com Node/curl e servidor fake. Nenhuma chamada paga ou execução real LLM foi necessária. O helper conversa-longa.mjs é localizado automaticamente pelo script, inclusive quando executado de outro diretório.
