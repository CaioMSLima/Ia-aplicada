# Quickstart 018 — War Room

Status: implementação validada. [Spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [dados](./data-model.md), [evidências](./validation.md).

## Pré-requisitos

Node 22.20+ da família 22 do projeto e npm. React/Vite ficam em pacote independente web/. Não são necessários modelos externos nem chave no modo local. Não ler arquivos de ambiente: usar variáveis do processo; Vite usa envDir false.

Na raiz efetiva deste checkout:

```powershell
npm ci
npm --prefix web ci
```

## API e frontend

Primeiro terminal, raiz:

```powershell
$env:CHAT_MODE = 'local'
$env:OPSPILOT_CORS_ORIGINS = '["http://127.0.0.1:5173","http://127.0.0.1:4173"]'
npm run dev -- --port 3000
```

Segundo terminal, raiz:

```powershell
npm --prefix web run dev
```

Abrir http://127.0.0.1:5173/opspilot/. Engrenagem → URL da API → http://127.0.0.1:3000/ → Salvar. A origem inicial da página é apenas o padrão; Vite e API em portas distintas precisam dessa configuração. localhost e 127.0.0.1 são origens diferentes.

Envie “liste serviços” para consultar. Envie “abra um incidente medium do checkout”: deve surgir um cartão pendente. Negar não executa a ação; Aprovar executa uma vez aquela proposta e mostra o resultado confirmado. “Ver raciocínio” abre os eventos de execução. Se a conexão falhar durante uma decisão, a interface consulta o estado sem repetir automaticamente o POST.

## Verificação

```powershell
npm run typecheck
npm test
npm --prefix web run typecheck
npm --prefix web test
npm --prefix web run build
npm --prefix web run test:e2e
```

O runner de navegador sobe desenvolvimento 5173, preview 4173 e API real de teste em memória 4319. Essas portas devem estar livres. Chromium é preparado, quando necessário, com:

```powershell
node web/node_modules/@playwright/test/cli.js install chromium
```

Testes puros de frontend e backend usam node:test; navegador usa o runner Playwright. As [evidências](./validation.md) registram comandos efetivos, versões, 437 testes backend, seis de frontend e cinco de navegador. A execução final do backend usou concorrência 2 no mesmo conjunto do npm test.

## Preview

```powershell
npm --prefix web run preview
```

Abrir http://127.0.0.1:4173/opspilot/ e configurar a API nessa origem também. O build mantém assets sob /opspilot/; a URL da API continua independente, inclusive quando possui prefixo como /gateway/. Preview não é deployment.

## Limites operacionais

URL, tema e userId local por API são persistidos. Mensagens e token de decisão ficam na memória da sessão; reload não reidrata cartões. Trocar API descarta o contexto da tela e ignora respostas tardias. Propostas não decididas expiram em 15 minutos. Execução única é por proposta, sem deduplicação entre mensagens novas.

O backend mantém o comportamento legado quando approvalMode é omitido. CORS/userId não substituem autenticação; esta versão mantém o servidor em loopback e não adiciona login. Para conhecer o protocolo de capability, consultar os [contratos](./contracts/README.md).

## Diagnóstico

- Assets 404: conferir caminho /opspilot/.
- API/CORS/rede: conferir URL configurada, servidor e origem permitida; a UI não afirma uma causa que o browser não consegue distinguir.
- Página HTTPS com API HTTP: conteúdo misto pode ser bloqueado; usar configuração de transporte compatível, sem contornar o browser.
- 202 incompleto: contrato incompatível, sem habilitar decisões.
- Resposta perdida da decisão: consultar estado antes de nova tentativa; não reenviar o chat.
- Preferência indisponível: a UI informa fallback em memória.

Histórico: este documento nasceu como roteiro futuro no planejamento. /speckit.implement autorizou implementá-lo; detalhes dos ajustes e falhas intermediárias estão nas [evidências](./validation.md). Revisões humanas formais continuam abertas.
