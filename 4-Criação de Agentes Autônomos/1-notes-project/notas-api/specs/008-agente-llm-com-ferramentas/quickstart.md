# Guia — Agente com LLM e ferramentas

Status: integração implementada; fluxo validado com fakes. Smoke com provedor real permanece não executado.
Referências: [plano](./plan.md), [contratos](./contracts/README.md), [modelo](./data-model.md), [pesquisa](./research.md).

## Validar o desenho offline agora

Na raiz de [package.json](../../package.json):

~~~powershell
node --import tsx specs/008-agente-llm-com-ferramentas/example.ts
~~~

O [exemplo](./example.ts) usa somente APIs existentes e SQLite :memory:. Não lê chave nem consulta rede. Exit 0 observado em Node 24.16.0: sete ferramentas convertidas para JSON Schema e composição de histórico validada. Isso não valida cliente OpenRouter ou estratégia futura.

## Testes da implementação

Executar:

~~~powershell
npm run typecheck
npm test
~~~

A suíte deve usar ModelClient fake e fetch fake, não modelo real. Incluir memória 0/2/12, isolamento, tools/observações, mutação negada, limites, cancelamento com conclusão tardia e falha depois de efeito persistido. O Node 22.20.0 portátil foi obtido em diretório temporário com checksum SHA-256 conferido, sem alterar o Node instalado (24.16.0). Os resultados finais estão nas [tarefas](./tasks.md).

## Modo local

CHAT_MODE ausente ou local mantém o comportamento atual sem chave, modelo ou rede LLM. Não carregar .env. Estratégia injetada por código tem prioridade, útil para testes.

## Smoke real opcional

Configurar no ambiente do terminal CHAT_MODE=llm, OPENROUTER_API_KEY e OPENROUTER_MODEL. Usar modelo escolhido pelo usuário que suporte ferramentas. Não colocar credencial nos documentos, no histórico de comandos ou no controle de versão.

Depois que chave/modelo já estiverem provisionados no ambiente, iniciar em um terminal:

~~~powershell
$env:CHAT_MODE = "llm"
$env:OPSPILOT_DB = ":memory:"
npm run dev
~~~

Essas alterações valem para o processo/terminal atual. Em outro terminal:

~~~powershell
$first = Invoke-RestMethod -Uri "http://localhost:3000/chat" -Method Post -ContentType "application/json" -Body (@{ message = "me chame de Caio" } | ConvertTo-Json)
$second = Invoke-RestMethod -Uri "http://localhost:3000/chat" -Method Post -ContentType "application/json" -Body (@{ message = "qual é meu nome?"; conversationId = $first.conversationId } | ConvertTo-Json)
$second.answer
$second.metrics
~~~

Esperado: resposta fundamentada no nome e historyMessages 2. Esse smoke chama um provedor externo e pode consumir créditos; não foi executado. O conteúdo da janela de histórico é enviado ao modelo configurado.

Para verificar ferramentas, usar consultas como “liste alertas”. Para testar abertura explicitamente em banco isolado: “abra um incidente sev2 do checkout”. low não é convertido para sev; serviços, inclusive auth quando cadastrado, são validados pelo cadastro atual. A política de mutação é conservadora: pedidos negados, condicionais, ambíguos ou fora das formas reconhecidas pedem esclarecimento.

## Limitações e diagnóstico

Sem ferramentas, action/data null. mode llm e trace descrevem a execução. Falha upstream retorna 502 sanitizado; timeout 504; teto de execução 422. Não repetir automaticamente um pedido de escrita depois de falha, pois uma ferramenta pode ter confirmado efeito antes da geração final falhar.

O nome pode sair da janela de 12 mensagens; não existe memória entre conversas nesta feature. O modo local não adquire interpretação semântica. O modelo real e suas ferramentas precisam ser verificados separadamente dos fakes.

O roteiro de smoke real não foi executado. Os testes determinísticos foram executados; evidências nas [tarefas](./tasks.md). Revisões humanas continuam pendentes.

## APIs entregues e configuração segura

A composição aceita environment, modelClient e llmOptions para testes; strategy explícita continua prioritária e ignora configuração automática. O ModelClient recebe mensagens/tools e AbortSignal. As definições são derivadas dos schemas atuais, sem SDK adicional.

Para informar chave sem gravá-la no histórico do terminal, use Read-Host -AsSecureString e copie o valor apenas para a variável de ambiente como no [README](../../README.md). Não cole chave em arquivo versionado, trace ou mensagem de chat.

Pedidos fora da gramática conservadora de mutação pedem esclarecimento; consultas e respostas com histórico continuam usando o modelo. A sintaxe de resolução exige UUID explícito no pedido atual. O teste com fake comprova o transporte de contexto, não a qualidade linguística do modelo configurado.

## Resultado final

154/154 testes passaram no Node 22.20.0, sem skips; typecheck e exemplo offline passaram. O runtime portátil foi usado apenas para validação. A suíte normal utiliza fakes e bancos isolados; não foi feito smoke com modelo real. Nos testes de CLI, apenas o aviso experimental SQLite conhecido é separado da saída da aplicação, sem suprimir outros erros.
