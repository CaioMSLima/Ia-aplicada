# Tasks

## 1. Contrato compartilhado

- [x] 1.1 Criar a biblioteca Nx `shared-types` e exportar `SpeakerDTO` com nome, e-mail, título e resumo obrigatórios. Verificar a resolução do ponto de entrada nos dois apps e testar com Jest um DTO válido e valores inválidos.

## 2. Recebimento no NestJS

- [x] 2.1 Adicionar a operação HTTP de submissão com `@Body()` e `ValidationPipe` restrito à operação. Verificar via Jest a aceitação de campos válidos e a exceção HTTP 400 para campo ausente, tipo ou formato inválido e propriedade extra.
- [x] 2.2 Exercitar a rota com requisição HTTP em um teste Jest para confirmar a ligação do pipe ao controller. Verificar a resposta HTTP 400 para payload inválido e sucesso para uma proposta válida.

## 3. Formulário Angular 22

- [ ] 3.1 Criar o componente standalone com Signals para os campos e o estado de envio. Verificar em Jest o estado inicial dos Signals, o botão desabilitado com formulário inválido e sua habilitação com dados válidos.
- [ ] 3.2 Associar rótulos e erros aos controles e anunciar o resultado do envio. Verificar atributos, associações e conteúdo da região de status em testes do DOM.
- [ ] 3.3 Integrar o cliente HTTP com payload tipado por `SpeakerDTO`. Verificar que o formulário só envia quando válido, impede envio repetido durante a requisição, confirma sucesso e preserva os valores em caso de erro.

## 4. Integração

- [ ] 4.1 Verificar no ambiente integrado que o formulário e a API concordam sobre casos válidos e inválidos e que o caminho completo é utilizável por teclado.
