# Design

## Context

Os apps Nx ficam em `frontend/` e `api/`. O frontend mantém a versão Angular 22 declarada pelo projeto. A biblioteca `shared-types` será nova e terá um ponto de entrada público.

## Goals / Non-Goals

**Goals:** manter um contrato de transporte compartilhado, validar a fronteira HTTP e expor um formulário acessível com estado derivado.

**Non-Goals:** avaliação de palestras, painel administrativo e notificações. O plano cobre o recebimento da proposta. Armazenamento durável fica fora deste recorte.

## Decisions

- **Contrato compartilhado.** Exportar `SpeakerDTO` como classe decorada com `class-validator`, sem dependência do NestJS. O controller importa a classe como valor e anota o parâmetro `@Body()` com ela para disponibilizar a metainformação usada em runtime. O Angular importa o mesmo DTO apenas como tipo para o payload do cliente HTTP, evitando depender da classe decorada em runtime.
- **Validação HTTP.** Limitar o `ValidationPipe` ao corpo da nova operação e planejar transformação para a classe, lista de propriedades permitidas e rejeição de propriedades extras. Evitar conversão implícita de tipos. Manter a validação no backend mesmo quando o formulário bloqueia o envio.
- **Formulário Angular.** Usar componente standalone e Signals para valores, interação e estado da requisição. Derivar a validade e a disponibilidade do botão a partir desse estado. Preferir controles nativos com rótulos, associar erros via `aria-describedby` e `aria-invalid` e anunciar o resultado do envio em região de status.
- **Recorte inicial.** Planejar nome do palestrante, e-mail, título e resumo como campos obrigatórios. Usar esses campos como contrato inicial para o formulário e para a operação de recebimento. Manter os valores preenchidos quando houver falha HTTP.

## Risks / Trade-offs

- As regras de interação do formulário podem divergir da validação HTTP. Cobrir os mesmos casos de fronteira nas duas suítes, com o backend como autoridade.
- Um teste que chama o método do controller diretamente não passa pela validação do corpo HTTP. Testar o pipe configurado em Jest e confirmar a integração da rota com uma requisição HTTP.
