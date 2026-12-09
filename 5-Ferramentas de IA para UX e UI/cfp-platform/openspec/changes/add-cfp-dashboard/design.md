# Design

## Context

O `AppController` valida o POST e retorna `{ received: true }`, mas descarta o corpo. O componente raiz `App` renderiza o formulário com envio simulado e as rotas estão vazias. As cores estão declaradas diretamente em `app.css` e `styles.css`.

## Goals / Non-Goals

**Goals:** usar o contrato compartilhado, preservar o fluxo do formulário e viabilizar uma listagem local navegável por teclado.

**Non-Goals:** persistência durável, autenticação e publicação do painel.

## Decisions

- Usar um array em memória no serviço NestJS. O POST só registra propostas após a validação existente e mantém sua resposta atual. O GET na mesma coleção retorna os dados no formato `SpeakerDTO[]`. A memória atende ao recorte local sem introduzir infraestrutura de banco.
- Separar o formulário do shell de roteamento, preservando seu comportamento na rota raiz. Registrar `CfpDashboardComponent` standalone em `/dashboard` e usar um link de navegação com o tratamento visual da ação principal.
- Usar `HttpClient` com URL relativa ao proxy existente, provendo o cliente no nível da aplicação caso a integração do formulário ainda não o tenha feito. O componente mantém as propostas em `WritableSignal<SpeakerDTO[]>` e distingue carregamento, erro e sucesso.
- Usar uma lista semântica de cards para acomodar resumos de tamanhos variados. Extrair tokens compartilhados a partir dos valores atuais do formulário e aplicá-los ao painel, preservando cor, tipografia, espaçamento e foco.

## Risks / Trade-offs

- Reiniciar a API esvazia a lista. O escopo é uma sessão local e não exige migração.
- O DTO inclui e-mail. O dashboard exibe apenas título, nome e resumo. O endpoint com o DTO completo fica no escopo local.
- Enquanto o formulário simular envios, a integração do dashboard pode ser verificada com POST direto. A verificação do fluxo via interface depende da integração HTTP de `add-cfp-feature`.
