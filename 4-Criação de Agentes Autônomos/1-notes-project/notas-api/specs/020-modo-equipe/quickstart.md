# Quickstart 020 — Modo equipe

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [validação](./validation.md).

## Uso implementado

Node 22 suportado pelo projeto. Instalar as dependências na raiz e em web quando necessário; não é preciso atualizar bibliotecas para esta feature. Usar o modo LLM e um modelo compatível com saída estruturada JSON Schema. Configurar o processo pelos mecanismos já existentes; nenhum arquivo .env é lido.

Na CLI, a partir da raiz:

~~~powershell
npm run chat -- --strategy team
~~~

O startup conserva os mecanismos de configuração existentes. A seleção vale para a sessão interativa. Sem flag, o roteador automático mantém react/planExecute/reflect; team é explícito nesta versão. A CLI conserva a política de aprovação dos clientes legados e a autorização pela mensagem original.

Via HTTP, com a API de teste já iniciada em modo LLM:

~~~powershell
$payload = '{"message":"Analise os alertas do checkout e prepare um plano de investigação.","userId":"u-42","strategy":"team","approvalMode":"required"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/chat -ContentType application/json -Body $payload
~~~

Esse pedido não autoriza criar incidente. Para escrita com approvalMode required, o fluxo existente retorna 202 e proposta para aprovar/negar; o supervisor não aprova operações.

## Comportamento

- Supervisor decide next/brief com withStructuredOutput; next admite analista, planejador, executor e done.
- Analista usa somente leituras, produz fatos das observações e não propõe soluções. Planejador não possui tools; executor respeita autorização e aprovação.
- Blackboard compartilha evidências, plano, resultados, pendências e contribuições somente dentro do request.
- Máximo de oito handoffs para especialistas. O teto global de dez tentativas LLM inclui supervisor e retries e pode encerrar a execução antes. Tools e deadline não são reiniciados.
- Handoff mostra origem/destino e objetivo público fixo por papel; a instrução privada do supervisor não é exposta. “Ver raciocínio” reconhece inline e persistido, com ocultação quando aplicável.
- Requests team são salvos como snapshots v3; dados v1/v2 e outras rotas continuam consultáveis. Nenhum banco de trabalho foi migrado para demonstrar a feature.

A interface ainda não tem seletor de estratégia; o suporte implementado nela é a renderização de traces team recebidos. Para selecionar team, usar o contrato HTTP ou a CLI.

## Verificação reproduzível

Com Node 22 no PATH:

~~~powershell
npm run typecheck
npm test
npm --prefix web run typecheck
npm --prefix web test
npm --prefix web run build
npm --prefix web run test:e2e -- e2e/team.spec.ts
~~~

Em máquinas com contenção de subprocessos, a execução serial equivalente usa as mesmas verificações e prazos:

~~~powershell
node --import tsx --test --test-concurrency=1 "src/**/*.test.ts"
~~~

O smoke usa servidores próprios de teste, API simulada e navegador Chromium disponível no ambiente. Não chama modelos externos, não publica Pages e não usa o banco operacional. Os testes backend injetam modelos/supervisor, clock e SQLite :memory:.

Cenários cobertos: estrutura inválida, oito/nove handoffs, teto global, isolamento entre requests, tools proibidas, tentativa de bypass por brief, IDs repetidos, mutação repetida, aprovação/negação/expiração, fallback, cancelamento, preservação v1/v2, snapshot v3, status e painel com conteúdo ocultado. Resultados e limites reais estão na [validação](./validation.md).

example.ts dispensado: os testes do supervisor exercitam a API real com transporte simulado, e os exemplos de uso acima cobrem a seleção sem introduzir outro programa. Nenhum comando de teste exige chave paga.
